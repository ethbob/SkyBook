import { requestApi } from '../api/client';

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

export interface PassengerInput {
  firstName: string;
  lastName: string;
  birthDate: string;
  passportNumber: string;
  nationality: string;
  passportExpiryDate: string;
  seatId: number;
  services: { serviceId: number; quantity: number }[];
}

export interface Booking {
  id: number;
  bookingCode: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
  totalPrice: string;
  expiresAt: string | null;
  createdAt: string;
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

export async function getBookings(signal?: AbortSignal): Promise<Booking[]> {
  const response = await requestApi('/bookings', { signal });
  return (await response.json()).items;
}

export async function getBooking(id: number, signal?: AbortSignal): Promise<Booking> {
  const response = await requestApi(`/bookings/${id}`, { signal });
  return (await response.json()).item;
}

export async function createPayment(id: number): Promise<string> {
  const response = await requestApi(`/bookings/${id}/payment`, { method: 'POST' });
  return (await response.json()).url;
}

export async function cancelBooking(id: number): Promise<Booking> {
  const response = await requestApi(`/bookings/${id}/cancel`, { method: 'POST' });
  return (await response.json()).item;
}
