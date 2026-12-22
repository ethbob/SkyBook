import express from 'express';
import { createServer } from 'node:http';
import { startRealtime } from './notifications/realtime.js';
import { notificationRoutes } from './notifications/routes.js';
import { fileURLToPath } from 'node:url';
import type { ErrorRequestHandler } from 'express';
import authRoutes from './auth/routes.js';
import { requireAdmin, requireAuth } from './auth/middleware.js';
import { checkOrigin } from './auth/origin.js';
import { adminCatalogRoutes, publicCatalogRoutes } from './catalog/routes.js';
import { adminFlightRoutes } from './flights/routes.js';
import { publicFlightRoutes } from './flights/public.js';
import { bookingRoutes, guestBookingRoutes } from './bookings/routes.js';
import { adminBookingRoutes } from './bookings/admin.js';
import { savedPassengerRoutes } from './passengers/routes.js';
import { startBookingExpiry } from './bookings/service.js';
import { stripeWebhook } from './payments/webhook.js';
import { startCheckoutExpiry } from './payments/service.js';
import { startTicketEmailDelivery } from './mail/ticketEmail.js';

const app = express();
const port = Number(process.env.PORT ?? 3000);
const production = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.use(checkOrigin);
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), stripeWebhook);
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', service: 'SkyBook API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/notifications', requireAuth, notificationRoutes);
app.use('/api/bookings', requireAuth, bookingRoutes);
app.use('/api/guest-bookings', guestBookingRoutes);
app.use('/api/account/passengers', requireAuth, savedPassengerRoutes);
app.use('/api/admin', requireAuth, requireAdmin, adminCatalogRoutes, adminFlightRoutes, adminBookingRoutes);
app.use('/api', publicCatalogRoutes, publicFlightRoutes);

app.use('/api', (_request, response) => {
  response.status(404).json({ message: 'Маршрут не найден' });
});

if (production) {
  const frontendDirectory = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
  app.use(express.static(frontendDirectory));
  app.get('/{*path}', (_request, response) => {
    response.sendFile('index.html', { root: frontendDirectory });
  });
}

const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
    response.status(400).json({ message: 'Некорректный JSON' });
    return;
  }

  if (error?.status === 413) {
    response.status(413).json({ message: 'Слишком большой запрос' });
    return;
  }

  console.error('API error:', error instanceof Error ? error.name : 'Unknown error');
  response.status(500).json({ message: 'Ошибка сервера' });
};
app.use(handleError);

const server = createServer(app);
startRealtime(server);
server.listen(port, production ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`SkyBook API is running on http://localhost:${port}`);
  startBookingExpiry();
  startCheckoutExpiry();
  startTicketEmailDelivery();
});
