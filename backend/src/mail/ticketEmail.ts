import { prisma } from '../db.js';
import { bookingSelect } from '../bookings/service.js';
import { generateTicketPdf } from '../tickets/pdf.js';
import { emailConfigured, sendEmail } from './sendEmail.js';
import { notifyBookingChanged } from '../notifications/realtime.js';

// Keep retries inside the provider's idempotency window.
const retryDelay = 60_000;
const retryWindow = 10 * 60_000;

export async function sendPendingTicketEmails() {
  if (!emailConfigured) return;
  const now = new Date();
  const expired = new Date(now.getTime() - retryWindow);
  await prisma.booking.updateMany({
    where: { status: 'CONFIRMED', ticketEmailStatus: 'PENDING', ticketEmailFirstAttemptAt: { lte: expired } },
    data: { ticketEmailStatus: 'FAILED' },
  });
  const pending = await prisma.booking.findMany({
    where: { status: 'CONFIRMED', ticketEmailStatus: 'PENDING',
      OR: [{ ticketEmailLastAttemptAt: null }, { ticketEmailLastAttemptAt: { lte: new Date(now.getTime() - retryDelay) } }] },
    select: { id: true, ticketEmailFirstAttemptAt: true, ticketEmailLastAttemptAt: true },
    orderBy: { id: 'asc' }, take: 10,
  });
  for (const item of pending) {
    // The conditional update claims this booking once across workers.
    const claimed = await prisma.booking.updateMany({
      where: { id: item.id, status: 'CONFIRMED', ticketEmailStatus: 'PENDING', ticketEmailLastAttemptAt: item.ticketEmailLastAttemptAt },
      data: { ticketEmailFirstAttemptAt: item.ticketEmailFirstAttemptAt ?? now, ticketEmailLastAttemptAt: now },
    });
    if (claimed.count !== 1) continue;
    try {
      const booking = await prisma.booking.findUniqueOrThrow({ where: { id: item.id }, select: { ...bookingSelect, userId: true, user: { select: { email: true } } } });
      if (booking.status !== 'CONFIRMED') continue;
      const email = booking.user?.email ?? booking.guestEmail;
      if (!email) throw new Error('Booking contact missing');
      const attachment = await generateTicketPdf(booking);
      const link = booking.userId === null ? 'Для управления заказом откройте защищённую ссылку из первого письма.' :
        `Ваш заказ: ${process.env.APP_ORIGIN ?? 'http://localhost:5173'}/account/bookings/${booking.id}`;
      const sent = await sendEmail({ to: email, subject: `SkyBook — электронные билеты ${booking.bookingCode}`,
        text: `Оплата бронирования ${booking.bookingCode} подтверждена.\nРейс ${booking.flight.flightNumber}: ${booking.flight.departureAirport.city} → ${booking.flight.arrivalAirport.city}.\nЭлектронные билеты всех пассажиров находятся в приложенном PDF.\n\n${link}`,
        idempotencyKey: `skybook-tickets-${booking.id}-${booking.bookingCode}`, attachments: [{ filename: `SkyBook-${booking.bookingCode}.pdf`, content: attachment }],
      });
      if (sent) {
        await prisma.booking.updateMany({ where: { id: item.id, ticketEmailStatus: 'PENDING' }, data: { ticketEmailStatus: 'SENT' } });
        notifyBookingChanged(booking.userId);
      }
    } catch (error) {
      console.error('Ticket email:', error instanceof Error ? error.name : 'Unknown error');
    }
  }
}

export function startTicketEmailDelivery() {
  if (!emailConfigured) return;
  let running = false;
  async function check() {
    if (running) return;
    running = true;
    try { await sendPendingTicketEmails(); }
    catch (error) { console.error('Ticket email worker:', error instanceof Error ? error.name : 'Unknown error'); }
    finally { running = false; }
  }
  void check();
  setInterval(check, 5000).unref();
}
