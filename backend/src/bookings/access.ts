import { createHash, randomBytes } from 'node:crypto';

export type BookingAccess = { userId: number } | { userId: null; guestAccessTokenHash: string };
export type BookingOwner = { userId: number } | { userId: null; guestEmail: string; guestAccessTokenHash: string };

export function createGuestToken() {
  return randomBytes(32).toString('hex');
}

export function hashGuestToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function getGuestAccess(authorization?: string): BookingAccess | null {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(authorization ?? '');
  return match ? { userId: null, guestAccessTokenHash: hashGuestToken(match[1]) } : null;
}

declare global {
  namespace Express {
    interface Locals {
      bookingAccess?: BookingAccess;
    }
  }
}
