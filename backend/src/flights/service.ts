import { FlightStatus, Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { CatalogConflict, CatalogValidationError } from '../catalog/crud.js';
import { aircraftSchema } from '../catalog/validation.js';
import { notifyFlightChanged, notifyUser } from '../notifications/realtime.js';
import type { FlightInput } from './validation.js';

const flightInclude = {
  departureAirport: { select: { id: true, airportCode: true, name: true, city: true } },
  arrivalAirport: { select: { id: true, airportCode: true, name: true, city: true } },
  aircraft: { select: { id: true, registrationNumber: true, model: true, rowCount: true, seatLayout: true } },
  _count: { select: { seats: true, bookings: true } },
} satisfies Prisma.FlightInclude;

const transactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

export function generateSeats(aircraft: { rowCount: number; seatLayout: string }) {
  const rowCount = aircraftSchema.shape.rowCount.safeParse(aircraft.rowCount);
  const layout = aircraftSchema.shape.seatLayout.safeParse(aircraft.seatLayout);
  if (!rowCount.success || !layout.success) {
    throw new CatalogConflict('Конфигурация выбранного самолёта некорректна');
  }

  const letters = layout.data.replace(/\|/g, '');
  const seats: { seatNumber: string }[] = [];
  for (let row = 1; row <= rowCount.data; row++) {
    for (const letter of letters) seats.push({ seatNumber: `${row}${letter}` });
  }
  return seats;
}

type FlightSchedule = Pick<FlightInput, 'departureAirportId' | 'arrivalAirportId' | 'aircraftId' | 'departureTime' | 'arrivalTime'>;

async function validateSchedule(transaction: Prisma.TransactionClient, schedule: FlightSchedule) {
  const fieldErrors: Record<string, string[]> = {};
  if (schedule.departureAirportId === schedule.arrivalAirportId) {
    fieldErrors.arrivalAirportId = ['Аэропорты вылета и прилёта должны отличаться'];
  }
  if (schedule.arrivalTime <= schedule.departureTime) {
    fieldErrors.arrivalTime = ['Время прилёта должно быть позже времени вылета'];
  }

  const airports = await transaction.airport.findMany({
    where: { id: { in: [schedule.departureAirportId, schedule.arrivalAirportId] } },
    select: { id: true },
  });
  if (!airports.some((airport) => airport.id === schedule.departureAirportId)) {
    fieldErrors.departureAirportId = ['Аэропорт вылета не найден'];
  }
  if (!airports.some((airport) => airport.id === schedule.arrivalAirportId)) {
    fieldErrors.arrivalAirportId = ['Аэропорт прилёта не найден'];
  }
  const aircraft = await transaction.aircraft.findUnique({ where: { id: schedule.aircraftId } });
  if (!aircraft) fieldErrors.aircraftId = ['Самолёт не найден'];

  if (!aircraft || Object.keys(fieldErrors).length > 0) throw new CatalogValidationError(fieldErrors);
  return aircraft;
}

async function assertNoFlightBookings(transaction: Prisma.TransactionClient, id: number, message: string) {
  const bookings = await transaction.booking.count({ where: { flightId: id } });
  const occupiedSeats = await transaction.flightSeat.count({ where: { flightId: id, status: { not: 'AVAILABLE' } } });
  if (bookings > 0 || occupiedSeats > 0) throw new CatalogConflict(message);
}

export function listFlights() {
  return prisma.flight.findMany({ include: flightInclude, orderBy: [{ departureTime: 'asc' }, { id: 'asc' }] });
}

export function findFlight(id: number) {
  return prisma.flight.findUnique({ where: { id }, include: flightInclude });
}

const statusLabels: Record<FlightStatus, string> = {
  SCHEDULED: 'По расписанию', DELAYED: 'Задержан', BOARDING: 'Посадка', DEPARTED: 'Вылетел', CANCELLED: 'Отменён',
};

export async function updateFlightStatus(id: number, status: FlightStatus) {
  const { item, userIds } = await prisma.$transaction(async (transaction) => {
    const current = await transaction.flight.findUniqueOrThrow({ where: { id }, include: flightInclude });
    if (current.status === status) return { item: current, userIds: [] as number[] };
    const item = await transaction.flight.update({ where: { id }, data: { status }, include: flightInclude });
    const bookings = await transaction.booking.findMany({
      where: { flightId: id, userId: { not: null }, OR: [{ status: 'CONFIRMED' }, { status: 'PENDING', expiresAt: { gt: new Date() } }] },
      select: { userId: true }, distinct: ['userId'],
    });
    const userIds = bookings.flatMap((booking) => booking.userId === null ? [] : [booking.userId]);
    await transaction.notification.createMany({ data: userIds.map((userId) => ({
      userId, message: `Рейс ${item.flightNumber}: статус изменён на «${statusLabels[status]}».`,
    })) });
    return { item, userIds };
  }, transactionOptions);
  notifyFlightChanged(id);
  for (const userId of userIds) notifyUser(userId);
  return item;
}

export function createFlight(data: FlightInput) {
  return prisma.$transaction(async (transaction) => {
    const aircraft = await validateSchedule(transaction, data);
    return transaction.flight.create({
      data: {
        ...data,
        seats: { createMany: { data: generateSeats(aircraft) } },
      },
      include: flightInclude,
    });
  }, transactionOptions);
}

export async function updateFlight(id: number, data: Partial<FlightInput>) {
  const item = await prisma.$transaction(async (transaction) => {
    const current = await transaction.flight.findUniqueOrThrow({ where: { id } });
    const next = { ...current, ...data };
    const aircraft = await validateSchedule(transaction, next);
    const aircraftChanged = next.aircraftId !== current.aircraftId;
    const routeChanged = next.departureAirportId !== current.departureAirportId
      || next.arrivalAirportId !== current.arrivalAirportId;

    if (aircraftChanged || routeChanged) {
      await assertNoFlightBookings(transaction, id, 'Нельзя изменить маршрут или самолёт рейса с бронированиями или занятыми местами');
    }

    if (aircraftChanged) {
      await transaction.flightSeat.deleteMany({ where: { flightId: id } });
      await transaction.flightSeat.createMany({
        data: generateSeats(aircraft).map((seat) => ({ ...seat, flightId: id })),
      });
    }

    return transaction.flight.update({ where: { id }, data, include: flightInclude });
  }, transactionOptions);
  notifyFlightChanged(id);
  return item;
}

export async function deleteFlight(id: number) {
  await prisma.$transaction(async (transaction) => {
    await transaction.flight.findUniqueOrThrow({ where: { id } });
    await assertNoFlightBookings(transaction, id, 'Нельзя удалить рейс с бронированиями или занятыми местами');
    await transaction.flightSeat.deleteMany({ where: { flightId: id } });
    await transaction.flight.delete({ where: { id } });
  }, transactionOptions);
  notifyFlightChanged(id);
}
