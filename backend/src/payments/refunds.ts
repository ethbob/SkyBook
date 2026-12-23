import { Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import { prisma } from '../db.js';
import { notifyBookingChanged, notifyFlightChanged, notifyUser } from '../notifications/realtime.js';
import { currency, stripe } from './stripe.js';

// A durable refund request stays associated with the successful payment until Stripe confirms it.
export async function processRequestedRefunds() {
  if (!stripe) return;
  const payments = await prisma.payment.findMany({
    where: { status: 'SUCCEEDED', refundRequestedAt: { not: null }, stripePaymentId: { not: null }, booking: { status: 'CONFIRMED' } },
  });
  for (const payment of payments) {
    try {
      const requestedAt = payment.refundRequestedAt!;
      if (!payment.refundAmount) throw new Error('Refund amount missing');
      const refundAmount = payment.refundAmount.mul(100).toNumber();
      const session = await stripe.checkout.sessions.retrieve(payment.stripePaymentId!);
      if (session.livemode || session.payment_status !== 'paid' || session.currency !== currency ||
        session.amount_total !== payment.amount.mul(100).toNumber() || session.client_reference_id !== String(payment.bookingId) || typeof session.payment_intent !== 'string') {
        throw new Error('Stripe payment does not match the booking');
      }
      const requestKey = `skybook-cancel-${session.id}-${requestedAt.getTime()}`;
      let refund: Stripe.Refund;
      if (payment.stripeRefundId) {
        refund = await stripe.refunds.retrieve(payment.stripeRefundId);
      } else {
        // Reconcile an earlier request whose response may have been lost, even after Stripe's idempotency window.
        const existing = await stripe.refunds.list({ payment_intent: session.payment_intent, limit: 100 });
        refund = existing.data.find((item) => item.metadata?.skybookRequest === requestKey)
          ?? await stripe.refunds.create({ payment_intent: session.payment_intent, amount: refundAmount,
            reason: 'requested_by_customer', metadata: { skybookRequest: requestKey } }, { idempotencyKey: requestKey });
        await prisma.payment.updateMany({ where: { id: payment.id, status: 'SUCCEEDED', refundRequestedAt: requestedAt }, data: { stripeRefundId: refund.id } });
      }
      if (refund.amount !== refundAmount || refund.currency !== currency || refund.payment_intent !== session.payment_intent) {
        throw new Error('Stripe refund does not match the payment');
      }
      if (refund.status === 'succeeded') {
        const booking = await prisma.$transaction(async (transaction) => {
          const changed = await transaction.payment.updateMany({ where: { id: payment.id, status: 'SUCCEEDED', refundRequestedAt: requestedAt }, data: { status: 'REFUNDED', refundedAt: new Date(), refundEmailStatus: 'PENDING' } });
          if (changed.count === 0) return;
          const booking = await transaction.booking.update({ where: { id: payment.bookingId }, data: { status: 'CANCELLED' } });
          await transaction.flightSeat.updateMany({ where: { status: 'BOOKED', passenger: { bookingId: payment.bookingId } }, data: { status: 'AVAILABLE', passengerId: null } });
          if (booking.userId !== null) {
            await transaction.notification.create({ data: {
              userId: booking.userId,
              message: `Возврат по бронированию ${booking.bookingCode} подтверждён Stripe: ${payment.refundAmount!.toFixed(2)} USD. Бронирование отменено.`,
            } });
          }
          return booking;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        if (booking) {
          notifyFlightChanged(booking.flightId);
          notifyBookingChanged(booking.userId);
          if (booking.userId !== null) notifyUser(booking.userId);
        }
      } else if (refund.status === 'failed' || refund.status === 'canceled') {
        await prisma.payment.updateMany({ where: { id: payment.id, status: 'SUCCEEDED', refundRequestedAt: requestedAt }, data: { refundRequestedAt: null } });
      }
    } catch (error) {
      // A transient failure leaves the request persisted for the next reconciliation pass.
      console.error('Stripe refund:', error instanceof Error ? error.name : 'Unknown error');
    }
  }
}
