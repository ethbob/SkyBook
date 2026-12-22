import { z } from 'zod';
import { isCountryCode } from '../catalog/countries.js';

const idSchema = z.number().int().positive().max(2147483647);
const nameSchema = z.string().trim().min(1).max(80);
const dateSchema = z.string().date();
const serviceSchema = z.object({ serviceId: idSchema, quantity: z.number().int().min(1).max(9) }).strict();
const passengerSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  birthDate: dateSchema,
  passportNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,30}$/),
  nationality: z.string().trim().toUpperCase().refine(isCountryCode, 'Выберите страну гражданства из списка'),
  passportExpiryDate: dateSchema,
  seatId: idSchema,
  services: z.array(serviceSchema).max(30),
}).strict().refine((value) => new Set(value.services.map((service) => service.serviceId)).size === value.services.length, 'Услуга указана дважды');

export const bookingSchema = z.object({
  flightId: idSchema,
  tariffId: idSchema,
  passengers: z.array(passengerSchema).min(1).max(9),
}).strict().refine((value) => new Set(value.passengers.map((passenger) => passenger.seatId)).size === value.passengers.length, 'Выберите отдельное место для каждого пассажира');

export type BookingInput = z.infer<typeof bookingSchema>;
