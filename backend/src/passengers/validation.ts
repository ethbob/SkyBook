import { z } from 'zod';
import { isCountryCode } from '../catalog/countries.js';

const nameSchema = z.string().trim().min(1).max(80);
export const identitySchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  birthDate: z.string().date(),
  passportNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,30}$/),
  nationality: z.string().trim().toUpperCase().refine(isCountryCode, 'Выберите страну гражданства из списка'),
  passportExpiryDate: z.string().date(),
}).strict();

export const savedPassengerSchema = identitySchema.extend({
  label: z.string().trim().max(80).optional(),
}).strict().refine((value) => value.birthDate <= new Date().toISOString().slice(0, 10) && value.passportExpiryDate >= value.birthDate,
  { path: ['birthDate'], message: 'Проверьте даты рождения и срока действия паспорта' });
