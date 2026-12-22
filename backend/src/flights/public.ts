import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { parseId } from '../catalog/crud.js';

const airportCode = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const searchSchema = z.object({
  from: airportCode,
  to: airportCode,
  date: z.string().date(),
  passengers: z.coerce.number().int().min(1).max(9).default(1),
  maxPrice: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/).optional(),
  departureFrom: time.optional(),
  departureTo: time.optional(),
  sort: z.enum(['departure-asc', 'departure-desc', 'price-asc', 'price-desc']).default('departure-asc'),
}).strict().refine((value) => value.from !== value.to, {
  path: ['to'], message: 'Выберите другой аэропорт прибытия',
}).refine((value) => !value.departureFrom || !value.departureTo || value.departureFrom <= value.departureTo, {
  path: ['departureTo'], message: 'Конец интервала должен быть не раньше начала',
});

const sortOrders: Record<z.infer<typeof searchSchema>['sort'], Prisma.FlightOrderByWithRelationInput> = {
  'departure-asc': { departureTime: 'asc' },
  'departure-desc': { departureTime: 'desc' },
  'price-asc': { basePrice: 'asc' },
  'price-desc': { basePrice: 'desc' },
};

const publicFlightSelect = {
  id: true, flightNumber: true, departureTime: true, arrivalTime: true, basePrice: true, status: true,
  departureAirport: { select: { airportCode: true, city: true, name: true } },
  arrivalAirport: { select: { airportCode: true, city: true, name: true } },
  aircraft: { select: { model: true } },
  _count: { select: { seats: { where: { status: 'AVAILABLE' } } } },
} satisfies Prisma.FlightSelect;

export const publicFlightRoutes = Router();

publicFlightRoutes.get('/flights', async (request, response) => {
  const result = searchSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({ message: 'Проверьте параметры поиска', fieldErrors: result.error.flatten().fieldErrors });
    return;
  }
  const { from, to, date, passengers, maxPrice, departureFrom, departureTo, sort } = result.data;
  // The timetable uses Minsk time (UTC+03:00).
  const dayStart = new Date(`${date}T00:00:00+03:00`);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const start = departureFrom ? new Date(`${date}T${departureFrom}:00+03:00`) : dayStart;
  const end = departureTo ? new Date(new Date(`${date}T${departureTo}:00+03:00`).getTime() + 60_000) : dayEnd;

  const flights = await prisma.flight.findMany({
    where: {
      departureAirport: { airportCode: from },
      arrivalAirport: { airportCode: to },
      departureTime: { gte: new Date(Math.max(start.getTime(), Date.now())), lt: end },
      status: { in: ['SCHEDULED', 'DELAYED'] },
      basePrice: maxPrice === undefined ? undefined : { lte: new Prisma.Decimal(maxPrice) },
    },
    select: publicFlightSelect,
    orderBy: [sortOrders[sort], { departureTime: 'asc' }, { id: 'asc' }],
  });
  const items = flights.filter((flight) => flight._count.seats >= passengers)
    .map(({ _count, ...flight }) => ({ ...flight, availableSeats: _count.seats }));
  response.json({ items });
});

publicFlightRoutes.get('/flights/:id', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор рейса' });
    return;
  }
  const flight = await prisma.flight.findUnique({ where: { id }, select: publicFlightSelect });
  if (!flight) {
    response.status(404).json({ message: 'Рейс не найден' });
    return;
  }
  const { _count, ...details } = flight;
  response.json({ item: { ...details, availableSeats: _count.seats } });
});

publicFlightRoutes.get('/flights/:id/seats', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор рейса' });
    return;
  }
  const flight = await prisma.flight.findUnique({
    where: { id },
    select: {
      aircraft: { select: { rowCount: true, seatLayout: true } },
      seats: { select: { id: true, seatNumber: true, status: true } },
    },
  });
  if (!flight) {
    response.status(404).json({ message: 'Рейс не найден' });
    return;
  }
  response.json({ ...flight.aircraft, items: flight.seats });
});
