import { Router } from 'express';
import { prisma } from '../db.js';
import { handleCatalogError, parseId } from '../catalog/crud.js';
import { savedPassengerSchema } from './validation.js';

export const savedPassengerRoutes = Router();
savedPassengerRoutes.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

savedPassengerRoutes.get('/', async (_request, response) => {
  const items = await prisma.savedPassenger.findMany({ where: { userId: response.locals.user!.id }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }] });
  response.json({ items });
});

savedPassengerRoutes.post('/', async (request, response) => {
  const result = savedPassengerSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({ message: 'Проверьте данные пассажира', fieldErrors: result.error.flatten().fieldErrors });
    return;
  }
  const { birthDate, passportExpiryDate, label, ...identity } = result.data;
  const item = await prisma.savedPassenger.create({ data: { ...identity, userId: response.locals.user!.id, label: label || null, birthDate: new Date(birthDate), passportExpiryDate: new Date(passportExpiryDate) } });
  response.status(201).json({ item });
});

savedPassengerRoutes.patch('/:id', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор' });
    return;
  }
  const result = savedPassengerSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({ message: 'Проверьте данные пассажира', fieldErrors: result.error.flatten().fieldErrors });
    return;
  }
  const { birthDate, passportExpiryDate, label, ...identity } = result.data;
  const item = await prisma.savedPassenger.update({ where: { id, userId: response.locals.user!.id }, data: { ...identity, label: label || null, birthDate: new Date(birthDate), passportExpiryDate: new Date(passportExpiryDate) } });
  response.json({ item });
});

savedPassengerRoutes.delete('/:id', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор' });
    return;
  }
  await prisma.savedPassenger.delete({ where: { id, userId: response.locals.user!.id } });
  response.sendStatus(204);
});
savedPassengerRoutes.use(handleCatalogError);
