import { z } from 'zod';
import { isCountryCode } from '../catalog/countries.js';

const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
const today = () => dateFormat.format(new Date());
const maximumExpiry = () => `${Number(today().slice(0, 4)) + 20}-12-31`;
const nameSchema = z.string().trim().min(1).max(80);
export const identitySchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  birthDate: z.string().date('Укажите корректную дату рождения').refine(date => date >= '1900-01-01' && date <= today(), 'Укажите дату рождения с 1900 года по сегодняшний день'),
  passportNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,30}$/),
  nationality: z.string().trim().toUpperCase().refine(isCountryCode, 'Выберите страну гражданства из списка'),
  passportExpiryDate: z.string().date('Укажите корректную дату срока действия паспорта').refine(date => date >= '1900-01-01' && date <= maximumExpiry(), 'Срок действия паспорта не может выходить за пределы ближайших 20 календарных лет'),
}).strict();

export const savedPassengerSchema = identitySchema.extend({
  label: z.string().trim().max(80).optional(),
}).strict().refine((value) => value.passportExpiryDate >= value.birthDate,
  { path: ['passportExpiryDate'], message: 'Срок действия паспорта не может быть раньше даты рождения' });
