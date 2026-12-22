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
  status: 'SCHEDULED' | 'DELAYED';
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
