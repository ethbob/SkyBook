import type { RequestHandler } from 'express';

const production = process.env.NODE_ENV === 'production';
const appOrigin = process.env.APP_ORIGIN;

if (production && !appOrigin) {
  throw new Error('APP_ORIGIN must be set in production');
}

const allowedOrigins = new Set([appOrigin ?? 'http://localhost:5173']);
if (!production) allowedOrigins.add('http://127.0.0.1:5173');

export function isAllowedOrigin(origin: string | undefined) {
  return !origin || allowedOrigins.has(origin);
}

export const checkOrigin: RequestHandler = (request, response, next) => {
  const origin = request.get('origin');
  const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(request.method);

  if (!readOnly && !isAllowedOrigin(origin)) {
    response.status(403).json({ message: 'Запрос с недопустимого источника' });
    return;
  }

  next();
};
