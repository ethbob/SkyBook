import type { CookieOptions, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

const cookieName = 'skybook_session';
const sessionDurationSeconds = 60 * 60;
const issuer = 'skybook';
const audience = 'skybook-web';

const secret = process.env.JWT_SECRET ?? '';
if (Buffer.byteLength(secret, 'utf8') < 32) {
  throw new Error('JWT_SECRET must contain at least 32 bytes');
}

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/',
};

export function setSession(response: Response, userId: number) {
  const token = jwt.sign({}, secret, {
    algorithm: 'HS256',
    subject: String(userId),
    issuer,
    audience,
    expiresIn: sessionDurationSeconds,
  });

  response.cookie(cookieName, token, {
    ...cookieOptions,
    maxAge: sessionDurationSeconds * 1000,
  });
}

export function clearSession(response: Response) {
  response.clearCookie(cookieName, cookieOptions);
}

export function getSession(request: Pick<Request, 'headers'>) {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith(`${cookieName}=`));

  if (!cookie) return null;

  try {
    const token = cookie.slice(cookieName.length + 1);
    const payload = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer,
      audience,
    });

    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      return null;
    }

    const userId = Number(payload.sub);
    return Number.isSafeInteger(userId) && userId > 0 && typeof payload.exp === 'number'
      ? { userId, expiresAt: payload.exp * 1000 } : null;
  } catch {
    return null;
  }
}

export function getSessionUserId(request: Pick<Request, 'headers'>): number | null {
  return getSession(request)?.userId ?? null;
}
