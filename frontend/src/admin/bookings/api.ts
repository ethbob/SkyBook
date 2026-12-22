import { requestApi } from '../../api/client';
import type { Booking } from '../../bookings/api';

interface Customer {
  firstName: string;
  lastName: string;
  email: string;
}

export interface BookingSummary extends Pick<Booking, 'id' | 'bookingCode' | 'guestEmail' | 'status' | 'totalPrice' | 'createdAt' | 'flight'> {
  user: Customer | null;
  _count: { passengers: number };
  payments: Pick<Booking['payments'][number], 'status' | 'refundRequestedAt'>[];
}

export interface AdminBooking extends Booking {
  user: Customer | null;
}

export interface BookingList {
  items: BookingSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export async function getAdminBookings(query: string, signal?: AbortSignal): Promise<BookingList> {
  const response = await requestApi(`/admin/bookings?${query}`, { signal });
  return response.json();
}

export async function getAdminBooking(id: number, signal?: AbortSignal): Promise<AdminBooking> {
  const response = await requestApi(`/admin/bookings/${id}`, { signal });
  return (await response.json()).item;
}

export const paymentStatusLabels = { PENDING: 'Ожидает оплаты', SUCCEEDED: 'Оплачено', FAILED: 'Не выполнено', REFUNDED: 'Возврат выполнен' };

export function paymentStatus(booking: Pick<BookingSummary, 'payments'>) {
  if (booking.payments.some((payment) => payment.status === 'SUCCEEDED' && payment.refundRequestedAt)) return 'Возврат обрабатывается';
  const relevant = booking.payments.find((payment) => payment.status === 'SUCCEEDED')
    ?? booking.payments.find((payment) => payment.status === 'REFUNDED') ?? booking.payments[0];
  return relevant ? paymentStatusLabels[relevant.status] : 'Не оплачено';
}

export const adminDateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Minsk' });
