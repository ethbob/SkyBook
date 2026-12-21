import { z } from 'zod';

export const emailSchema = z.string()
  .trim()
  .email('Введите корректный адрес электронной почты')
  .max(254, 'Адрес слишком длинный')
  .transform((email) => email.toLowerCase());

const nameSchema = z.string()
  .trim()
  .min(1, 'Заполните поле')
  .max(80, 'Введите не более 80 символов');

const passwordSchema = z.string()
  .min(1, 'Введите пароль')
  .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, {
    message: 'Пароль не должен превышать 72 байта в UTF-8',
  });

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema.refine((password) => password.length >= 8, {
    message: 'Пароль должен содержать не менее 8 символов',
  }),
  firstName: nameSchema,
  lastName: nameSchema,
}).strict();

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
}).strict();
