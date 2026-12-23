import { Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import { prisma } from '../db.js';
import { CatalogConflict } from '../catalog/crud.js';
import type { BookingAccess } from '../bookings/access.js';
import { currency, stripe } from './stripe.js';
import { notifyBookingChanged, notifyFlightChanged, notifyUser } from '../notifications/realtime.js';
import { processRequestedRefunds } from './refunds.js';

const transactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };
const toCents = (amount: Prisma.Decimal) => amount.mul(100).toNumber();
const appOrigin = process.env.APP_ORIGIN ?? 'http://localhost:5173';

export async function createCheckout(access: BookingAccess, bookingId: number) {
  if (!stripe) throw new CatalogConflict('Тестовая оплата Stripe пока не настроена');
  const booking = await prisma.booking.findFirst({ where: { id: bookingId, ...access }, include: { flight: true } });
  if (!booking) return null;
  if (booking.status !== 'PENDING' || !booking.expiresAt || booking.expiresAt <= new Date() ||
    !['SCHEDULED', 'DELAYED'].includes(booking.flight.status) || booking.flight.departureTime <= new Date()) {
    throw new CatalogConflict('Бронирование больше недоступно для оплаты');
  }
  const existing = await prisma.payment.findFirst({ where: { bookingId, stripePaymentId: { not: null }, status: 'PENDING' } });
  if (existing?.stripePaymentId) {
    const session = await stripe.checkout.sessions.retrieve(existing.stripePaymentId);
    if (session.status === 'open' && session.url) return session.url;
    throw new CatalogConflict('Платёж уже обрабатывается или платёжная сессия закрыта');
  }
  const amount = toCents(booking.totalPrice);
  if (amount < 50 || amount > 99_999_999) throw new CatalogConflict('Сумма заказа выходит за допустимые пределы оплаты Stripe');
  const returnUrl = booking.userId === null ? `${appOrigin}/guest-bookings/${booking.id}` : `${appOrigin}/account/bookings/${booking.id}`;
  const session = await stripe.checkout.sessions.create({
    mode: 'payment', allowed_payment_method_types: ['card'], locale: 'ru', adaptive_pricing: { enabled: false },
    success_url: `${returnUrl}?payment=success`, cancel_url: `${returnUrl}?payment=cancelled`,
    client_reference_id: String(booking.id), metadata: { bookingId: String(booking.id) },
    customer_email: booking.guestEmail ?? undefined,
    line_items: [{ quantity: 1, price_data: { currency, unit_amount: amount, product_data: { name: `SkyBook — ${booking.bookingCode}` } } }],
  }, { idempotencyKey: `skybook-checkout-${booking.id}-${booking.bookingCode}` });
  if (session.livemode || !session.url) throw new CatalogConflict('Не удалось создать тестовую платёжную сессию');
  // Use the Checkout Session ID as the external reference until a payment is processed.
  await prisma.payment.upsert({
    where: { stripePaymentId: session.id }, update: {},
    create: { bookingId, stripePaymentId: session.id, amount: booking.totalPrice },
  });
  const current = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
  if (current.status !== 'PENDING' || !current.expiresAt || current.expiresAt <= new Date()) {
    throw new CatalogConflict('Срок резервирования истёк');
  }
  return session.url;
}

// Return a decision only after committing all local payment, booking, seat and ticket changes.
export async function confirmPayment(session: Stripe.Checkout.Session) {
  if (session.livemode || session.payment_status !== 'paid' || session.currency !== currency) return 'ignored';
  const result = await prisma.$transaction(async (transaction) => {
    const payment = await transaction.payment.findUnique({
      where: { stripePaymentId: session.id }, include: { booking: { include: { passengers: true, flight: true } } },
    });
    if (!payment || session.client_reference_id !== String(payment.bookingId) || session.amount_total !== toCents(payment.amount)) return 'ignored';
    if (payment.status === 'SUCCEEDED' || payment.status === 'REFUNDED') return 'already-processed';
    const booking = payment.booking;
    const now = new Date();
    const active = booking.status === 'PENDING' && booking.expiresAt && booking.expiresAt > now
      && ['SCHEDULED', 'DELAYED'].includes(booking.flight.status) && booking.flight.departureTime > now;
    const reservedSeats = await transaction.flightSeat.count({ where: { status: 'RESERVED', passenger: { bookingId: booking.id } } });
    if (!active || reservedSeats !== booking.passengers.length) return 'refund';
    await transaction.booking.update({ where: { id: booking.id }, data: { status: 'CONFIRMED', ticketEmailStatus: 'PENDING' } });
    await transaction.flightSeat.updateMany({ where: { status: 'RESERVED', passenger: { bookingId: booking.id } }, data: { status: 'BOOKED' } });
    await transaction.payment.update({ where: { id: payment.id }, data: { status: 'SUCCEEDED', paidAt: now } });
    await transaction.ticket.createMany({ data: booking.passengers.map((passenger) => ({ passengerId: passenger.id, ticketNumber: `SB-${booking.bookingCode}-${passenger.id}` })) });
    if (booking.userId !== null) {
      await transaction.notification.create({ data: {
        userId: booking.userId, message: `Оплата бронирования ${booking.bookingCode} подтверждена. Электронные билеты доступны в личном кабинете.`,
      } });
    }
    return { flightId: booking.flightId, userId: booking.userId };
  }, transactionOptions);
  if (typeof result === 'object') {
    notifyFlightChanged(result.flightId);
    notifyBookingChanged(result.userId);
    if (result.userId !== null) notifyUser(result.userId);
    return 'confirmed';
  }
  return result;
}

export async function processCompletedSession(session: Stripe.Checkout.Session) {
  const result = await confirmPayment(session);
  if (result !== 'refund') return;
  if (!stripe || typeof session.payment_intent !== 'string') throw new Error('Stripe payment reference missing');
  const refund = await stripe.refunds.create({ payment_intent: session.payment_intent }, { idempotencyKey: `skybook-late-refund-${session.id}` });
  const currentRefund = refund.status === 'succeeded' ? refund : await stripe.refunds.retrieve(refund.id);
  if (currentRefund.status !== 'succeeded') throw new Error('Stripe refund is not complete');
  const userId = await prisma.$transaction(async (transaction) => {
    const payment = await transaction.payment.findUnique({ where: { stripePaymentId: session.id }, include: { booking: true } });
    if (!payment) return null;
    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: { notIn: ['SUCCEEDED', 'REFUNDED'] } },
      data: { status: 'REFUNDED', refundEmailStatus: 'PENDING', paidAt: new Date(), refundedAt: new Date(),
        stripeRefundId: currentRefund.id, refundAmount: new Prisma.Decimal(currentRefund.amount).div(100) },
    });
    if (updated.count !== 1) return null;
    if (payment.booking.userId !== null) {
      await transaction.notification.create({ data: {
        userId: payment.booking.userId,
        message: `Оплата бронирования ${payment.booking.bookingCode} поступила после завершения резерва. Полный возврат подтверждён Stripe.`,
      } });
    }
    return payment.booking.userId;
  }, transactionOptions);
  if (userId !== null) {
    notifyBookingChanged(userId);
    notifyUser(userId);
  }
}

export async function markSessionExpired(sessionId: string) {
  await prisma.payment.updateMany({ where: { stripePaymentId: sessionId, status: 'PENDING' }, data: { status: 'FAILED' } });
}

// Stripe's minimum automatic Checkout expiry is 30 minutes. Close it once the local 15-minute hold ends.
export async function closeExpiredCheckouts() {
  if (!stripe) return;
  const payments = await prisma.payment.findMany({ where: { status: 'PENDING', stripePaymentId: { not: null }, booking: { OR: [{ status: 'EXPIRED' }, { status: 'CANCELLED' }] } }, select: { stripePaymentId: true } });
  for (const payment of payments) {
    const sessionId = payment.stripePaymentId!;
    try {
      let session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.status === 'open') session = await stripe.checkout.sessions.expire(sessionId);
      if (session.status === 'expired') await markSessionExpired(sessionId);
      if (session.payment_status === 'paid') await processCompletedSession(session);
    } catch (error) {
      // Retry on the next pass, including if Checkout completed while it was being closed.
      console.error('Stripe checkout expiry:', error instanceof Error ? error.name : 'Unknown error');
    }
  }
}

export function startCheckoutExpiry() {
  if (!stripe) return;
  let running = false;
  async function check() {
    if (running) return;
    running = true;
    try { await closeExpiredCheckouts(); await processRequestedRefunds(); } catch (error) { console.error('Stripe expiry:', error instanceof Error ? error.name : 'Unknown error'); }
    finally { running = false; }
  }
  void check();
  setInterval(check, 5000).unref();
}
