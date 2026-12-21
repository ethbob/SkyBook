import { Prisma } from '@prisma/client';
import { Router, type ErrorRequestHandler } from 'express';
import type { z } from 'zod';

interface CatalogActions<Input extends object> {
  list(): Promise<unknown[]>;
  find(id: number): Promise<unknown | null>;
  create(data: Input): Promise<unknown>;
  update(id: number, data: Partial<Input>): Promise<unknown>;
  remove(id: number): Promise<unknown>;
}

export class CatalogConflict extends Error {}

export class CatalogValidationError extends Error {
  constructor(public readonly fieldErrors: Record<string, string[]>) {
    super('Проверьте данные');
  }
}

export function parseId(value: string) {
  const id = Number(value);
  return /^\d+$/.test(value) && Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

export function createCatalogRouter<Input extends object>(
  createSchema: z.ZodType<Input, z.ZodTypeDef, unknown>,
  updateSchema: z.ZodType<Partial<Input>, z.ZodTypeDef, unknown>,
  actions: CatalogActions<Input>,
) {
  const router = Router();

  router.get('/', async (_request, response) => {
    response.json({ items: await actions.list() });
  });

  router.get('/:id', async (request, response) => {
    const id = parseId(request.params.id);
    if (id === null) {
      response.status(400).json({ message: 'Некорректный идентификатор' });
      return;
    }

    const item = await actions.find(id);
    if (!item) {
      response.status(404).json({ message: 'Запись не найдена' });
      return;
    }
    response.json({ item });
  });

  router.post('/', async (request, response) => {
    const result = createSchema.safeParse(request.body);
    if (!result.success) {
      response.status(400).json({ message: 'Проверьте данные', fieldErrors: result.error.flatten().fieldErrors });
      return;
    }
    response.status(201).json({ item: await actions.create(result.data) });
  });

  router.patch('/:id', async (request, response) => {
    const id = parseId(request.params.id);
    if (id === null) {
      response.status(400).json({ message: 'Некорректный идентификатор' });
      return;
    }

    const result = updateSchema.safeParse(request.body);
    if (!result.success) {
      response.status(400).json({ message: 'Проверьте данные', fieldErrors: result.error.flatten().fieldErrors });
      return;
    }
    if (Object.keys(result.data).length === 0) {
      response.status(400).json({ message: 'Укажите поля для изменения' });
      return;
    }
    response.json({ item: await actions.update(id, result.data) });
  });

  router.delete('/:id', async (request, response) => {
    const id = parseId(request.params.id);
    if (id === null) {
      response.status(400).json({ message: 'Некорректный идентификатор' });
      return;
    }
    await actions.remove(id);
    response.sendStatus(204);
  });

  return router;
}

export const handleCatalogError: ErrorRequestHandler = (error, request, response, next) => {
  if (error instanceof CatalogValidationError) {
    response.status(400).json({ message: error.message, fieldErrors: error.fieldErrors });
    return;
  }
  if (error instanceof CatalogConflict) {
    response.status(409).json({ message: error.message });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      response.status(409).json({ message: 'Запись с таким уникальным значением уже существует' });
      return;
    }
    if (error.code === 'P2003') {
      response.status(409).json({ message: request.method === 'DELETE'
        ? 'Запись используется в других данных и не может быть удалена'
        : 'Связанная запись больше недоступна' });
      return;
    }
    if (error.code === 'P2025') {
      response.status(404).json({ message: 'Запись не найдена' });
      return;
    }
    if (error.code === 'P2034') {
      response.status(409).json({ message: 'Данные были изменены одновременно. Повторите операцию' });
      return;
    }
  }
  next(error);
};
