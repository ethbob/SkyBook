import { Router } from 'express';
import { handleCatalogError, parseId } from '../catalog/crud.js';
import { cancelBooking, createBooking, findBooking, listBookings } from './service.js';
import { bookingSchema } from './validation.js';
import { createCheckout } from '../payments/service.js';
import { stripe } from '../payments/stripe.js';

export const bookingRoutes = Router();
bookingRoutes.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

bookingRoutes.get('/', async (_request, response) => {
  response.json({ items: await listBookings(response.locals.user!.id) });
});

bookingRoutes.get('/:id', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const item = await findBooking(response.locals.user!.id, id);
  if (!item) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  response.json({ item });
});

bookingRoutes.post('/', async (request, response) => {
  const result = bookingSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({ message: 'Проверьте данные пассажиров, мест и услуг', fieldErrors: result.error.flatten().fieldErrors });
    return;
  }
  response.status(201).json({ item: await createBooking(response.locals.user!.id, result.data) });
});
bookingRoutes.post('/:id/payment', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const url = await createCheckout(response.locals.user!.id, id);
  if (!url) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  response.json({ url });
});
bookingRoutes.post('/:id/cancel', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const item = await findBooking(response.locals.user!.id, id);
  if (!item) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  if (item.status === 'CONFIRMED' && !stripe) {
    response.status(503).json({ message: 'Возврат средств временно недоступен' });
    return;
  }
  const result = await cancelBooking(response.locals.user!.id, id);
  response.status(result?.status === 'CONFIRMED' ? 202 : 200).json({ item: result });
});
bookingRoutes.use(handleCatalogError);
