import { FlightStatus } from '@prisma/client';
import { z } from 'zod';
import { priceSchema } from '../catalog/validation.js';

const referenceId = z.number().int().positive('Выберите запись из справочника').max(2147483647);
const flightTime = z.string()
  .datetime({ offset: true, message: 'Укажите дату и время с часовым поясом' })
  .transform((value) => new Date(value))
  .refine((value) => Number.isFinite(value.getTime()), 'Некорректная дата или время');

export const flightSchema = z.object({
  flightNumber: z.string().trim().toUpperCase().min(1, 'Введите номер рейса').max(20, 'Введите не более 20 символов'),
  departureAirportId: referenceId,
  arrivalAirportId: referenceId,
  aircraftId: referenceId,
  departureTime: flightTime,
  arrivalTime: flightTime,
  basePrice: priceSchema,
}).strict();

export const flightStatusSchema = z.object({
  status: z.nativeEnum(FlightStatus),
}).strict();

export type FlightInput = z.infer<typeof flightSchema>;
