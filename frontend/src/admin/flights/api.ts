import { requestApi } from '../../api/client';

export const flightStatusLabels = {
  SCHEDULED: 'По расписанию',
  DELAYED: 'Задержан',
  BOARDING: 'Посадка',
  DEPARTED: 'Вылетел',
  CANCELLED: 'Отменён',
} as const;

export type FlightStatus = keyof typeof flightStatusLabels;

interface FlightAirport {
  id: number;
  airportCode: string;
  name: string;
  city: string;
}

interface FlightAircraft {
  id: number;
  registrationNumber: string;
  model: string;
  rowCount: number;
  seatLayout: string;
}

export interface FlightInput {
  flightNumber: string;
  departureAirportId: number;
  arrivalAirportId: number;
  aircraftId: number;
  departureTime: string;
  arrivalTime: string;
  basePrice: string;
}

export interface Flight extends FlightInput {
  id: number;
  status: FlightStatus;
  departureAirport: FlightAirport;
  arrivalAirport: FlightAirport;
  aircraft: FlightAircraft;
  _count: { seats: number; bookings: number };
}

export async function getFlights(): Promise<Flight[]> {
  const response = await requestApi('/admin/flights');
  const data: { items: Flight[] } = await response.json();
  return data.items;
}

export async function saveFlight(id: number | null, data: Partial<FlightInput>) {
  const response = await requestApi(`/admin/flights${id === null ? '' : `/${id}`}`, {
    method: id === null ? 'POST' : 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result: { item: Flight } = await response.json();
  return result.item;
}

export async function updateFlightStatus(id: number, status: FlightStatus) {
  const response = await requestApi(`/admin/flights/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  const result: { item: Flight } = await response.json();
  return result.item;
}

export async function deleteFlight(id: number) {
  await requestApi(`/admin/flights/${id}`, { method: 'DELETE' });
}
