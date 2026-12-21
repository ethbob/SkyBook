import type { RequestHandler } from 'express';
import { prisma } from '../db.js';
import { clearSession, getSessionUserId } from './session.js';
import { publicUserSelect } from './user.js';

export const requireAuth: RequestHandler = async (request, response, next) => {
  const userId = getSessionUserId(request);
  if (userId === null) {
    response.status(401).json({ message: 'Войдите в аккаунт' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });

  if (!user) {
    clearSession(response);
    response.status(401).json({ message: 'Войдите в аккаунт' });
    return;
  }

  response.locals.user = user;
  next();
};

export const requireAdmin: RequestHandler = (_request, response, next) => {
  if (response.locals.user?.role !== 'ADMIN') {
    response.status(403).json({ message: 'Недостаточно прав доступа' });
    return;
  }

  next();
};
