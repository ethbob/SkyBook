import { prisma } from '../db.js';
import { createFlight } from '../flights/service.js';

async function seedDemo() {
  const airports = await Promise.all([
    prisma.airport.upsert({ where: { airportCode: 'MSQ' }, update: {}, create: { airportCode: 'MSQ', city: 'Минск', name: 'Национальный аэропорт Минск', country: 'Беларусь' } }),
    prisma.airport.upsert({ where: { airportCode: 'IST' }, update: {}, create: { airportCode: 'IST', city: 'Стамбул', name: 'Аэропорт Стамбул', country: 'Турция' } }),
  ]);
  const aircraft = await prisma.aircraft.upsert({
    where: { registrationNumber: 'DEMO-737' }, update: {},
    create: { registrationNumber: 'DEMO-737', model: 'Boeing 737', rowCount: 30, seatLayout: 'ABC|DEF' },
  });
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

  const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
  const today = new Date(`${dateFormatter.format(new Date())}T00:00:00+03:00`);
  for (let day = 0; day < 3; day++) {
    const date = dateFormatter.format(new Date(today.getTime() + day * 86_400_000));
    for (const [index, schedule] of [
      { number: 'SB101', hour: '09', from: airports[0], to: airports[1], price: '120.00' },
      { number: 'SB102', hour: '15', from: airports[1], to: airports[0], price: '135.00' },
      { number: 'SB103', hour: '22', from: airports[0], to: airports[1], price: '150.00' },
    ].entries()) {
      const departureTime = new Date(`${date}T${schedule.hour}:00:00+03:00`);
      if (departureTime <= new Date()) continue;
      if (await prisma.flight.findFirst({ where: { flightNumber: schedule.number, departureTime } })) continue;
      await createFlight({
        flightNumber: schedule.number, departureAirportId: schedule.from.id, arrivalAirportId: schedule.to.id,
        aircraftId: aircraft.id, departureTime, arrivalTime: new Date(departureTime.getTime() + (index === 1 ? 180 : 165) * 60_000),
        basePrice: schedule.price,
      });
    }
  }
  console.log(`Демонстрационные рейсы добавлены на ${dateFormatter.format(today)} и два следующих дня.`);
}

seedDemo().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
