import { prisma } from '../db.js';
import { generateSeats } from '../flights/service.js';
import { destinations, minsk, demoRoutes } from './demoSchedule.js';
import type { Prisma } from '@prisma/client';

const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
const dayMs = 86_400_000;
const scheduleDays = 30;

async function seedDemo() {
  const airports = new Map<string, number>();
  for (const { airportCode, name, city, country } of [minsk, ...destinations]) {
    const airport = await prisma.airport.upsert({
      where: { airportCode }, update: {}, create: { airportCode, name, city, country },
    });
    airports.set(airportCode, airport.id);
  }

  // Distinct aircraft for each recurring departure keeps the sample schedules independent.
  const schedules: Array<{
    flightNumber: string; from: number; to: number; aircraftId: number;
    duration: number; minute: number; price: number; slot: number;
  }> = [];
  for (const route of demoRoutes) {
    for (const [direction, codes] of [[route.from, route.to], [route.to, route.from]].entries()) {
      const [from, to] = codes;
      const departureMinutes = route.frequency === 4 ? [390, 630, 960, 1260]
        : route.frequency === 3 ? [420, 810, 1170]
        : route.frequency === 2 ? [540, 1080] : [660];
      for (const [slot, minute] of departureMinutes.entries()) {
        const registrationNumber = `DEMO-${from}-${to}-${slot + 1}`;
        const longHaul = route.duration >= 420;
        const aircraft = await prisma.aircraft.upsert({
          where: { registrationNumber }, update: {},
          create: {
            registrationNumber,
            model: longHaul ? 'Airbus A330' : 'Boeing 737',
            rowCount: longHaul ? 28 : 20,
            seatLayout: longHaul ? 'AB|CDEF|GH' : 'ABC|DEF',
          },
        });
        schedules.push({
          flightNumber: `SB-${from}-${to}-${slot + 1}`,
          from: airports.get(from)!, to: airports.get(to)!, aircraftId: aircraft.id,
          duration: route.duration, minute: minute + direction * 45, price: route.price, slot,
        });
      }
    }
  }

  for (const tariff of [
    { name: 'Эконом Лайт', description: 'Перелёт с ручной кладью', additionalPrice: 0, includedBaggageKg: 0 },
    { name: 'Эконом Стандарт', description: 'Перелёт с ручной кладью и багажом', additionalPrice: 30, includedBaggageKg: 23 },
  ]) {
    if (!await prisma.tariff.findFirst({ where: { name: tariff.name } })) await prisma.tariff.create({ data: tariff });
  }
  for (const service of [
    { name: 'Дополнительный багаж', description: 'Одно дополнительное багажное место', price: 25 },
    { name: 'Питание на борту', description: 'Горячее питание', price: 12 },
  ]) {
    if (!await prisma.service.findFirst({ where: { name: service.name } })) await prisma.service.create({ data: service });
  }

  const today = new Date(`${dateFormatter.format(new Date())}T00:00:00+03:00`);
  const aircrafts = await prisma.aircraft.findMany({
    where: { id: { in: schedules.map(schedule => schedule.aircraftId) } },
  });
  const seatsByAircraft = new Map(aircrafts.map(aircraft => [aircraft.id, generateSeats(aircraft)]));
  let createdFlights = 0;
  let createdSeats = 0;

  for (let day = 0; day < scheduleDays; day++) {
    const dayStart = new Date(today.getTime() + day * dayMs);
    const dayEnd = new Date(dayStart.getTime() + dayMs);
    const result = await prisma.$transaction(async transaction => {
      // Serialize concurrent seed invocations without changing any existing flight or booking.
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(351002, 104)::text`;
      const existing = await transaction.flight.findMany({
        where: {
          flightNumber: { in: schedules.map(schedule => schedule.flightNumber) },
          departureTime: { gte: dayStart, lt: dayEnd },
        },
        select: { flightNumber: true },
      });
      const scheduledNumbers = new Set(existing.map(flight => flight.flightNumber));
      const newFlights: Prisma.FlightCreateManyInput[] = [];
      for (const schedule of schedules) {
        const departureTime = new Date(dayStart.getTime() + schedule.minute * 60_000);
        if (departureTime <= new Date() || scheduledNumbers.has(schedule.flightNumber)) continue;
        // A deterministic variation makes the price and time filters useful on every date.
        const variation = [0, 27, -12, 42][schedule.slot] + (dayStart.getUTCDay() % 3) * 8;
        newFlights.push({
          flightNumber: schedule.flightNumber, departureAirportId: schedule.from, arrivalAirportId: schedule.to,
          aircraftId: schedule.aircraftId, departureTime,
          arrivalTime: new Date(departureTime.getTime() + schedule.duration * 60_000),
          basePrice: schedule.price + variation,
        });
      }
      if (!newFlights.length) return { flights: 0, seats: 0 };
      const flights = await transaction.flight.createManyAndReturn({
        data: newFlights, select: { id: true, aircraftId: true },
      });
      const seats = flights.flatMap(flight => seatsByAircraft.get(flight.aircraftId)!.map(seat => ({
        ...seat, flightId: flight.id,
      })));
      await transaction.flightSeat.createMany({ data: seats });
      return { flights: flights.length, seats: seats.length };
    }, { timeout: 60_000 });
    createdFlights += result.flights;
    createdSeats += result.seats;
  }
  console.log(`Демонстрационное расписание на ${scheduleDays} дней: ${airports.size} аэропортов, добавлено ${createdFlights} рейсов и ${createdSeats} мест.`);
}

seedDemo().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
