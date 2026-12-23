import { prisma } from '../db.js';
import { emailConfigured, sendEmail } from './sendEmail.js';

const retryDelay = 60_000;
const retryWindow = 10 * 60_000;
const moneyFormatter = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD' });
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Minsk' });
const money = (amount: { toString(): string }) => moneyFormatter.format(Number(amount.toString()));

export async function sendPendingRefundEmails() {
  if (!emailConfigured) return;
  const now = new Date();
  await prisma.payment.updateMany({
    where: { status: 'REFUNDED', refundEmailStatus: 'PENDING', refundEmailFirstAttemptAt: { lte: new Date(now.getTime() - retryWindow) } },
    data: { refundEmailStatus: 'FAILED' },
  });
  const pending = await prisma.payment.findMany({
    where: { status: 'REFUNDED', refundEmailStatus: 'PENDING', OR: [
      { refundEmailLastAttemptAt: null }, { refundEmailLastAttemptAt: { lte: new Date(now.getTime() - retryDelay) } },
    ] },
    include: { booking: { include: { user: { select: { email: true } }, flight: { include: { departureAirport: true, arrivalAirport: true } } } } },
    orderBy: { id: 'asc' }, take: 10,
  });
  for (const payment of pending) {
    const claimed = await prisma.payment.updateMany({
      where: { id: payment.id, status: 'REFUNDED', refundEmailStatus: 'PENDING', refundEmailLastAttemptAt: payment.refundEmailLastAttemptAt },
      data: { refundEmailFirstAttemptAt: payment.refundEmailFirstAttemptAt ?? now, refundEmailLastAttemptAt: now },
    });
    if (claimed.count !== 1) continue;
    try {
      const booking = payment.booking;
      const email = booking.user?.email ?? booking.guestEmail;
      if (!email || payment.refundAmount === null || !payment.refundedAt || !payment.stripeRefundId) throw new Error('Refund details missing');
      const retained = payment.amount.sub(payment.refundAmount);
      const link = booking.userId === null ? 'Для просмотра заказа откройте защищённую ссылку из первого письма.' :
        `Ваш заказ: ${process.env.APP_ORIGIN ?? 'http://localhost:5173'}/account/bookings/${booking.id}`;
      const sent = await sendEmail({
        to: email, subject: `SkyBook — возврат средств ${booking.bookingCode}`,
        text: [
          `Возврат средств по бронированию ${booking.bookingCode} подтверждён Stripe.`,
          `Рейс ${booking.flight.flightNumber}: ${booking.flight.departureAirport.city} → ${booking.flight.arrivalAirport.city}.`,
          `Дата возврата: ${dateFormatter.format(payment.refundedAt)} (по Минску).`,
          `Оплачено: ${money(payment.amount)}.`, `Возвращено: ${money(payment.refundAmount)}.`, `Удержано: ${money(retained)}.`,
          `Идентификатор возврата Stripe: ${payment.stripeRefundId}.`,
          'Возврат выполнен на исходный способ оплаты в тестовом режиме Stripe.', '', link,
        ].join('\n'),
        idempotencyKey: `skybook-refund-${payment.id}-${booking.bookingCode}`,
      });
      if (sent) await prisma.payment.updateMany({ where: { id: payment.id, refundEmailStatus: 'PENDING' }, data: { refundEmailStatus: 'SENT' } });
    } catch (error) {
      console.error('Refund email:', error instanceof Error ? error.name : 'Unknown error');
    }
  }
}
