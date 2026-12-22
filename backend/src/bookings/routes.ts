import { Router } from 'express';
import { handleCatalogError, parseId } from '../catalog/crud.js';
import { cancelBooking, createBooking, findBooking, listBookings } from './service.js';
import { bookingSchema, guestBookingSchema } from './validation.js';
import { createGuestToken, getGuestAccess, hashGuestToken } from './access.js';
import { guestBookingLink, sendGuestBookingEmail } from '../mail/guestBooking.js';
import { createCheckout } from '../payments/service.js';
import { stripe } from '../payments/stripe.js';
import { generateTicketPdf } from '../tickets/pdf.js';

export const bookingRoutes = Router();
export const guestBookingRoutes = Router();

for (const router of [bookingRoutes, guestBookingRoutes]) {
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
}

bookingRoutes.use((_request, response, next) => {
  response.locals.bookingAccess = { userId: response.locals.user!.id };
  next();
});

bookingRoutes.get('/', async (_request, response) => {
  response.json({ items: await listBookings(response.locals.user!.id) });
});

bookingRoutes.post('/', async (request, response) => {
  const result = bookingSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({ message: 'Проверьте данные пассажиров, мест и услуг', fieldErrors: result.error.flatten().fieldErrors });
    return;
  }
  response.status(201).json({ item: await createBooking({ userId: response.locals.user!.id }, result.data) });
});

guestBookingRoutes.post('/', async (request, response) => {
  const result = guestBookingSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({ message: 'Проверьте электронную почту и данные пассажиров', fieldErrors: result.error.flatten().fieldErrors });
    return;
  }
  const token = createGuestToken();
  const { email, booking } = result.data;
  const item = await createBooking({ userId: null, guestEmail: email, guestAccessTokenHash: hashGuestToken(token) }, booking);
  const link = guestBookingLink(item.id, token);
  const emailSent = await sendGuestBookingEmail(email, item.id, item.bookingCode, link);
  response.status(201).json({ item, token, emailSent });
});

guestBookingRoutes.use((request, response, next) => {
  const access = getGuestAccess(request.get('authorization'));
  if (!access) {
    response.status(404).json({ message: 'Бронирование не найдено или ссылка недействительна' });
    return;
  }
  response.locals.bookingAccess = access;
  next();
});

const bookingActions = Router();
bookingActions.get('/:id', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const item = await findBooking(response.locals.bookingAccess!, id);
  if (!item) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  response.json({ item });
});

bookingActions.get('/:id/tickets', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const item = await findBooking(response.locals.bookingAccess!, id);
  if (!item) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  if (item.status !== 'CONFIRMED') {
    response.status(409).json({ message: 'Электронные билеты доступны после подтверждения оплаты' });
    return;
  }
  const pdf = await generateTicketPdf(item);
  response.attachment(`SkyBook-${item.bookingCode}.pdf`).type('application/pdf').send(pdf);
});

bookingActions.post('/:id/payment', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const url = await createCheckout(response.locals.bookingAccess!, id);
  if (!url) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  response.json({ url });
});

bookingActions.post('/:id/cancel', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const access = response.locals.bookingAccess!;
  const item = await findBooking(access, id);
  if (!item) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  if (item.status === 'CONFIRMED' && !stripe) {
    response.status(503).json({ message: 'Возврат средств временно недоступен' });
    return;
  }
  const result = await cancelBooking(access, id);
  response.status(result?.status === 'CONFIRMED' ? 202 : 200).json({ item: result });
});

for (const router of [bookingRoutes, guestBookingRoutes]) {
  router.use(bookingActions);
  router.use(handleCatalogError);
}
