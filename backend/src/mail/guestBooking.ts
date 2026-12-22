import nodemailer from 'nodemailer';

const smtpHost = process.env.SMTP_HOST;
const smtpPort = Number(process.env.SMTP_PORT ?? 587);
const smtpUser = process.env.SMTP_USER;
const smtpPassword = process.env.SMTP_PASSWORD;
const sender = process.env.SMTP_FROM;
const transport = smtpHost && smtpUser && smtpPassword && sender ? nodemailer.createTransport({
  host: smtpHost, port: smtpPort, secure: smtpPort === 465, requireTLS: smtpPort !== 465,
  auth: { user: smtpUser, pass: smtpPassword }, connectionTimeout: 8000, greetingTimeout: 5000, socketTimeout: 8000,
}) : null;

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

export async function sendGuestBookingEmail(email: string, bookingCode: string, link: string) {
  if (!transport || !sender) return false;
  try {
    const result = await transport.sendMail({ from: sender, to: email, ...guestBookingMessage(bookingCode, link) });
    return result.accepted.length > 0;
  } catch (error) {
    // Never log the message, recipient or private access link.
    console.error('Booking email:', error instanceof Error ? error.name : 'Unknown error');
    return false;
  }
}
