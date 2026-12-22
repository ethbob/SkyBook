import { BookingStatus, Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { parseId } from '../catalog/crud.js';
import { bookingSelect } from './service.js';

const pageSize = 20;
const searchSchema = z.object({
  search: z.string().trim().max(120).default(''),
  status: z.nativeEnum(BookingStatus).optional(),
  sort: z.enum(['newest', 'oldest', 'price-asc', 'price-desc']).default('newest'),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
}).strict();
const sortOrders: Record<z.infer<typeof searchSchema>['sort'], Prisma.BookingOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  oldest: { createdAt: 'asc' },
  'price-asc': { totalPrice: 'asc' },
  'price-desc': { totalPrice: 'desc' },
};
const customerSelect = { select: { firstName: true, lastName: true, email: true } } as const;
const listSelect = {
  id: true, bookingCode: true, guestEmail: true, status: true, totalPrice: true, createdAt: true,
  user: customerSelect,
  flight: bookingSelect.flight,
  _count: { select: { passengers: true } },
  payments: { select: { status: true, refundRequestedAt: true }, orderBy: { id: 'desc' } },
} satisfies Prisma.BookingSelect;

export const adminBookingRoutes = Router();
const router = Router();
router.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

router.get('/', async (request, response) => {
  const result = searchSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({ message: 'Проверьте параметры поиска бронирований' });
    return;
  }
  const { search, status, sort, page } = result.data;
  const where: Prisma.BookingWhereInput = { status };
  if (search) {
    where.AND = search.split(/\s+/).map((word) => {
      const match = { contains: word.replace(/[\\_%]/g, '\\$&'), mode: 'insensitive' as const };
      return { OR: [
        { bookingCode: match }, { guestEmail: match }, { flight: { flightNumber: match } },
        { user: { is: { OR: [{ email: match }, { firstName: match }, { lastName: match }] } } },
        { passengers: { some: { OR: [{ firstName: match }, { lastName: match }] } } },
      ] };
    });
  }
  const [total, items] = await prisma.$transaction([
    prisma.booking.count({ where }),
    prisma.booking.findMany({ where, select: listSelect, orderBy: [sortOrders[sort], { id: sort === 'oldest' ? 'asc' : 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  response.json({ items, total, page, pageSize });
});

router.get('/:id', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор бронирования' });
    return;
  }
  const item = await prisma.booking.findUnique({ where: { id }, select: { ...bookingSelect, user: customerSelect } });
  if (!item) {
    response.status(404).json({ message: 'Бронирование не найдено' });
    return;
  }
  response.json({ item });
});

adminBookingRoutes.use('/bookings', router);
