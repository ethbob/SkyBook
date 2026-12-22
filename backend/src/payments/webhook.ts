import type { RequestHandler } from 'express';
import { stripe, webhookSecret } from './stripe.js';
import { markSessionExpired, processCompletedSession } from './service.js';

export const stripeWebhook: RequestHandler = async (request, response) => {
  if (!stripe) {
    response.status(503).json({ message: 'Stripe не настроен' });
    return;
  }
  const signature = request.get('stripe-signature');
  if (!signature || !Buffer.isBuffer(request.body)) {
    response.status(400).json({ message: 'Отсутствует подпись Stripe' });
    return;
  }
  let event;
  try { event = stripe.webhooks.constructEvent(request.body, signature, webhookSecret); }
  catch { response.status(400).json({ message: 'Некорректная подпись Stripe' }); return; }
  if (event.livemode) {
    response.status(400).json({ message: 'Поддерживаются только тестовые платежи' });
    return;
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    await processCompletedSession(event.data.object);
  } else if (event.type === 'checkout.session.expired') {
    await markSessionExpired(event.data.object.id);
  }
  response.sendStatus(200);
};
