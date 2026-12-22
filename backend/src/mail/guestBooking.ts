import { sendEmail } from './sendEmail.js';

export function guestBookingLink(id: number, token: string) {
  const origin = process.env.APP_ORIGIN ?? 'http://localhost:5173';
  return `${origin}/guest-bookings/${id}#token=${token}`;
}

export function guestBookingMessage(bookingCode: string, link: string) {
  return {
    subject: `SkyBook — бронирование ${bookingCode}`,
    text: `Ваше бронирование ${bookingCode} создано. Места зарезервированы на 15 минут.\n\nОткройте защищённую ссылку, чтобы оплатить заказ, просмотреть билеты или отменить бронирование:\n${link}\n\nСохраните это письмо. Ссылка предоставляет доступ к заказу, поэтому не передавайте её посторонним.`,
  };
}

export function sendGuestBookingEmail(email: string, bookingId: number, bookingCode: string, link: string) {
  return sendEmail({ to: email, ...guestBookingMessage(bookingCode, link), idempotencyKey: `skybook-guest-${bookingId}-${bookingCode}` });
}
