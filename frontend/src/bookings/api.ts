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
  passengers: { id: number; firstName: string; lastName: string; ticketPrice: string; seat: { seatNumber: string } | null;
    bookingServices: { quantity: number; price: string; service: { name: string } }[] }[];
}

export const bookingStatusLabels = { PENDING: 'Ожидает оплаты', CONFIRMED: 'Подтверждён', CANCELLED: 'Отменён', EXPIRED: 'Срок резерва истёк' };
export const priceFormatter = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
