import { requestApi } from '../api/client';

export interface Airport {
  id: number;
  airportCode: string;
  name: string;
  city: string;
  country: string;
}

export interface SearchFlight {
  id: number;
  flightNumber: string;
  departureTime: string;
  arrivalTime: string;
  basePrice: string;
  status: 'SCHEDULED' | 'DELAYED' | 'BOARDING' | 'DEPARTED' | 'CANCELLED';
  departureAirport: Pick<Airport, 'airportCode' | 'city' | 'name'>;
  arrivalAirport: Pick<Airport, 'airportCode' | 'city' | 'name'>;
  aircraft: { model: string };
  availableSeats: number;
}

export async function getAirports(): Promise<Airport[]> {
  const response = await requestApi('/airports');
  return (await response.json()).items;
}

export async function searchFlights(query: string, signal?: AbortSignal): Promise<SearchFlight[]> {
  const response = await requestApi(`/flights?${query}`, { signal });
  return (await response.json()).items;
}

export interface Tariff {
  id: number;
  name: string;
  description: string;
  additionalPrice: string;
  includedBaggageKg: number;
}

export interface FlightSeat {
  id: number;
  seatNumber: string;
  status: 'AVAILABLE' | 'RESERVED' | 'BOOKED';
}

export interface SeatMap {
  rowCount: number;
  seatLayout: string;
  items: FlightSeat[];
}

export async function getFlight(id: number, signal?: AbortSignal): Promise<SearchFlight> {
  const response = await requestApi(`/flights/${id}`, { signal });
  return (await response.json()).item;
}

export async function getFlightSeats(id: number, signal?: AbortSignal): Promise<SeatMap> {
  const response = await requestApi(`/flights/${id}/seats`, { signal });
  return response.json();
}

export async function getTariffs(): Promise<Tariff[]> {
  const response = await requestApi('/tariffs');
  return (await response.json()).items;
}
