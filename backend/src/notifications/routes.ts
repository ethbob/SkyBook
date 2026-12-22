import { Router } from 'express';
import { prisma } from '../db.js';
import { parseId } from '../catalog/crud.js';
import { notifyUser } from './realtime.js';

export const notificationRoutes = Router();
notificationRoutes.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

notificationRoutes.get('/', async (_request, response) => {
  const userId = response.locals.user!.id;
  const [items, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  response.json({ items, unreadCount });
});

notificationRoutes.patch('/:id/read', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор' });
    return;
  }
  const userId = response.locals.user!.id;
  const result = await prisma.notification.updateMany({ where: { id, userId }, data: { isRead: true } });
  if (!result.count) {
    response.status(404).json({ message: 'Уведомление не найдено' });
    return;
  }
  notifyUser(userId);
  response.sendStatus(204);
});
