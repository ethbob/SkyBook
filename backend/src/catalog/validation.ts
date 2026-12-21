import { z } from 'zod';

const shortText = z.string().trim().min(1, 'Заполните поле').max(150, 'Введите не более 150 символов');
const description = z.string().trim().min(1, 'Введите описание').max(1000, 'Введите не более 1000 символов');

export const priceSchema = z.union([z.number().finite(), z.string().trim()])
  .transform((value) => String(value))
  .refine((value) => /^\d{1,10}(\.\d{1,2})?$/.test(value), {
    message: 'Укажите неотрицательную цену с точностью до двух знаков после запятой',
  });

const seatLayout = z.string().trim().toUpperCase()
  .regex(/^[A-Z]+(?:\|[A-Z]+)*$/, 'Укажите кресла буквами, разделяя группы проходом: ABC|DEF')
  .refine((layout) => {
    const letters = layout.replace(/\|/g, '');
    return new Set(letters).size === letters.length;
  }, 'Буквы кресел в одном ряду должны быть уникальными');

export const airportSchema = z.object({
  airportCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Код аэропорта должен состоять из трёх латинских букв'),
  name: shortText,
  city: shortText,
  country: shortText,
}).strict();

export const aircraftSchema = z.object({
  registrationNumber: z.string().trim().toUpperCase().min(1, 'Введите бортовой номер').max(30, 'Введите не более 30 символов'),
  model: shortText,
  rowCount: z.number().int('Количество рядов должно быть целым числом').min(1, 'Нужен хотя бы один ряд').max(200, 'Допускается не более 200 рядов'),
  seatLayout,
}).strict();

export const tariffSchema = z.object({
  name: shortText,
  description,
  additionalPrice: priceSchema,
  includedBaggageKg: z.number().int('Вес багажа должен быть целым числом').min(0, 'Вес не может быть отрицательным').max(2147483647),
}).strict();

export const serviceSchema = z.object({
  name: shortText,
  description,
  price: priceSchema,
}).strict();

export type AircraftInput = z.infer<typeof aircraftSchema>;
