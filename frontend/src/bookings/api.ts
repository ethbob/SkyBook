import { requestApi } from '../api/client';
import type { PassengerIdentity } from '../passengers/api';

export interface Country {
  code: string;
  name: string;
}

export async function getCountries(): Promise<Country[]> {
  const response = await requestApi('/countries');
  return (await response.json()).items;
}

export interface Service {
  id: number;
  name: string;
  description: string;
  price: string;
}

export interface PassengerInput extends PassengerIdentity {
  seatId: number;
  services: { serviceId: number; quantity: number }[];
}

export interface Booking {
  id: number;
  bookingCode: string;
  guestEmail: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
  totalPrice: string;
  expiresAt: string | null;
  createdAt: string;
  ticketEmailStatus: 'PENDING' | 'SENT' | 'FAILED' | null;
  flight: {
    id: number;
    flightNumber: string;
    departureTime: string;
    arrivalTime: string;
    departureAirport: { city: string; airportCode: string };
    arrivalAirport: { city: string; airportCode: string };
  };
  tariff: { name: string };
  payments: { status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED'; amount: string; paidAt: string | null; refundedAt: string | null; refundRequestedAt: string | null; refundAmount: string | null; stripeRefundId: string | null }[];
  passengers: { id: number; firstName: string; lastName: string; ticketPrice: string; ticket: { ticketNumber: string } | null; seat: { seatNumber: string } | null;
    bookingServices: { quantity: number; price: string; service: { name: string } }[] }[];
}

export const bookingStatusLabels = { PENDING: 'Зарезервировано, ожидает оплаты', CONFIRMED: 'Подтверждён', CANCELLED: 'Отменён', EXPIRED: 'Срок резерва истёк' };
export const priceFormatter = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD' });

export function calculateRefund(amount: string) {
  const cents = Math.round(Number(amount) * 100);
  return Math.round(cents * 75 / 100) / 100;
}

export async function getServices(): Promise<Service[]> {
  const response = await requestApi('/services');
  return (await response.json()).items;
}

export async function createBooking(input: { flightId: number; tariffId: number; passengers: PassengerInput[] }): Promise<Booking> {
  const response = await requestApi('/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  return (await response.json()).item;
}

export async function createGuestBooking(email: string, input: { flightId: number; tariffId: number; passengers: PassengerInput[] }): Promise<{ item: Booking; token: string; emailSent: boolean }> {
  const response = await requestApi('/guest-bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, booking: input }) });
  return response.json();
}

function bookingPath(id: number, guestToken?: string) {
  return `/${guestToken ? 'guest-bookings' : 'bookings'}/${id}`;
}

function guestHeaders(guestToken?: string) {
  return guestToken ? { Authorization: `Bearer ${guestToken}` } : undefined;
}

export async function getBookings(signal?: AbortSignal): Promise<Booking[]> {
  const response = await requestApi('/bookings', { signal });
  return (await response.json()).items;
}

export async function getBooking(id: number, signal?: AbortSignal, guestToken?: string): Promise<Booking> {
  const response = await requestApi(bookingPath(id, guestToken), { signal, headers: guestHeaders(guestToken) });
  return (await response.json()).item;
}

export async function createPayment(id: number, guestToken?: string): Promise<string> {
  const response = await requestApi(`${bookingPath(id, guestToken)}/payment`, { method: 'POST', headers: guestHeaders(guestToken) });
  return (await response.json()).url;
}

export async function cancelBooking(id: number, guestToken?: string): Promise<Booking> {
  const response = await requestApi(`${bookingPath(id, guestToken)}/cancel`, { method: 'POST', headers: guestHeaders(guestToken) });
  return (await response.json()).item;
}

export async function downloadTickets(id: number, bookingCode: string, guestToken?: string) {
  const response = await requestApi(`${bookingPath(id, guestToken)}/tickets`, { headers: guestHeaders(guestToken) });
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `SkyBook-${bookingCode}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
