import { requestApi } from '../api/client';

export interface PassengerIdentity {
  firstName: string;
  lastName: string;
  birthDate: string;
  passportNumber: string;
  nationality: string;
  passportExpiryDate: string;
}

export interface SavedPassenger extends PassengerIdentity {
  id: number;
  label: string | null;
}

export type SavedPassengerInput = PassengerIdentity & { label: string };

export const emptyIdentity: PassengerIdentity = { firstName: '', lastName: '', birthDate: '', passportNumber: '', nationality: '', passportExpiryDate: '' };

export function passengerIdentity(passenger: PassengerIdentity): PassengerIdentity {
  return {
    firstName: passenger.firstName, lastName: passenger.lastName,
    birthDate: passenger.birthDate.slice(0, 10), passportNumber: passenger.passportNumber,
    nationality: passenger.nationality, passportExpiryDate: passenger.passportExpiryDate.slice(0, 10),
  };
}

export async function getSavedPassengers(signal?: AbortSignal): Promise<SavedPassenger[]> {
  const response = await requestApi('/account/passengers', { signal });
  return (await response.json()).items;
}

export async function savePassenger(id: number | null, input: SavedPassengerInput): Promise<SavedPassenger> {
  const response = await requestApi(`/account/passengers${id === null ? '' : `/${id}`}`, {
    method: id === null ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  return (await response.json()).item;
}

export async function deletePassenger(id: number) {
  await requestApi(`/account/passengers/${id}`, { method: 'DELETE' });
}
