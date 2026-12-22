import { z } from 'zod';
import { identitySchema } from '../passengers/validation.js';

const idSchema = z.number().int().positive().max(2147483647);
const serviceSchema = z.object({ serviceId: idSchema, quantity: z.number().int().min(1).max(9) }).strict();
const passengerSchema = identitySchema.extend({
  seatId: idSchema,
  services: z.array(serviceSchema).max(30),
}).strict().refine((value) => new Set(value.services.map((service) => service.serviceId)).size === value.services.length, 'Услуга указана дважды');

export const bookingSchema = z.object({
  flightId: idSchema,
  tariffId: idSchema,
  passengers: z.array(passengerSchema).min(1).max(9),
}).strict().refine((value) => new Set(value.passengers.map((passenger) => passenger.seatId)).size === value.passengers.length, 'Выберите отдельное место для каждого пассажира');

export type BookingInput = z.infer<typeof bookingSchema>;

export const guestBookingSchema = z.object({
  email: z.string().trim().email('Введите корректную электронную почту').max(254).toLowerCase(),
  booking: bookingSchema,
}).strict();
