import { FlightStatus, Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { CatalogConflict, CatalogValidationError } from '../catalog/crud.js';
import { aircraftSchema } from '../catalog/validation.js';
import type { FlightInput } from './validation.js';

const flightInclude = {
  departureAirport: { select: { id: true, airportCode: true, name: true, city: true } },
  arrivalAirport: { select: { id: true, airportCode: true, name: true, city: true } },
  aircraft: { select: { id: true, registrationNumber: true, model: true, rowCount: true, seatLayout: true } },
  _count: { select: { seats: true, bookings: true } },
} satisfies Prisma.FlightInclude;

const transactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

function generateSeats(aircraft: { rowCount: number; seatLayout: string }) {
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

export function updateFlightStatus(id: number, status: FlightStatus) {
  return prisma.flight.update({ where: { id }, data: { status }, include: flightInclude });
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

export function updateFlight(id: number, data: Partial<FlightInput>) {
  return prisma.$transaction(async (transaction) => {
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
}

export function deleteFlight(id: number) {
  return prisma.$transaction(async (transaction) => {
    await transaction.flight.findUniqueOrThrow({ where: { id } });
    await assertNoFlightBookings(transaction, id, 'Нельзя удалить рейс с бронированиями или занятыми местами');
    await transaction.flightSeat.deleteMany({ where: { flightId: id } });
    await transaction.flight.delete({ where: { id } });
  }, transactionOptions);
}
