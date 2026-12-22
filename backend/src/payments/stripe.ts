import Stripe from 'stripe';

export const currency = 'usd';
const secretKey = process.env.STRIPE_SECRET_KEY ?? '';
export const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? '';

// The coursework accepts only Stripe test-mode credentials.
export const stripe = secretKey.startsWith('sk_test_') && webhookSecret.startsWith('whsec_')
  ? new Stripe(secretKey, { maxNetworkRetries: 2, timeout: 10_000 })
  : null;
