import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../db.js';
import { countries } from './countries.js';
import { CatalogConflict, createCatalogRouter, handleCatalogError } from './crud.js';
import { aircraftSchema, airportSchema, serviceSchema, tariffSchema, type AircraftInput } from './validation.js';

export const adminCatalogRoutes = Router();
export const publicCatalogRoutes = Router();

const listAirports = () => prisma.airport.findMany({ orderBy: { airportCode: 'asc' } });
const listTariffs = () => prisma.tariff.findMany({ orderBy: [{ additionalPrice: 'asc' }, { id: 'asc' }] });
const listServices = () => prisma.service.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] });

adminCatalogRoutes.use('/airports', createCatalogRouter(airportSchema, airportSchema.partial(), {
  list: listAirports,
  find: (id) => prisma.airport.findUnique({ where: { id } }),
  create: (data) => prisma.airport.create({ data }),
  update: (id, data) => prisma.airport.update({ where: { id }, data }),
  remove: (id) => prisma.airport.delete({ where: { id } }),
}));

async function updateAircraft(id: number, data: Partial<AircraftInput>) {
  return prisma.$transaction(async (transaction) => {
    const aircraft = await transaction.aircraft.findUniqueOrThrow({ where: { id } });
    const layoutChanged = (data.rowCount !== undefined && data.rowCount !== aircraft.rowCount)
      || (data.seatLayout !== undefined && data.seatLayout !== aircraft.seatLayout);

    if (layoutChanged && await transaction.flight.count({ where: { aircraftId: id } }) > 0) {
      throw new CatalogConflict('Нельзя изменить конфигурацию салона самолёта, назначенного на рейс');
    }

    return transaction.aircraft.update({ where: { id }, data });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

adminCatalogRoutes.use('/aircrafts', createCatalogRouter(aircraftSchema, aircraftSchema.partial(), {
  list: () => prisma.aircraft.findMany({ orderBy: { registrationNumber: 'asc' } }),
  find: (id) => prisma.aircraft.findUnique({ where: { id } }),
  create: (data) => prisma.aircraft.create({ data }),
  update: updateAircraft,
  remove: (id) => prisma.aircraft.delete({ where: { id } }),
}));

adminCatalogRoutes.use('/tariffs', createCatalogRouter(tariffSchema, tariffSchema.partial(), {
  list: listTariffs,
  find: (id) => prisma.tariff.findUnique({ where: { id } }),
  create: (data) => prisma.tariff.create({ data }),
  update: (id, data) => prisma.tariff.update({ where: { id }, data }),
  remove: (id) => prisma.tariff.delete({ where: { id } }),
}));

adminCatalogRoutes.use('/services', createCatalogRouter(serviceSchema, serviceSchema.partial(), {
  list: listServices,
  find: (id) => prisma.service.findUnique({ where: { id } }),
  create: (data) => prisma.service.create({ data }),
  update: (id, data) => prisma.service.update({ where: { id }, data }),
  remove: (id) => prisma.service.delete({ where: { id } }),
}));

adminCatalogRoutes.use(handleCatalogError);

publicCatalogRoutes.get('/airports', async (_request, response) => {
  response.json({ items: await listAirports() });
});
publicCatalogRoutes.get('/tariffs', async (_request, response) => {
  response.json({ items: await listTariffs() });
});
publicCatalogRoutes.get('/services', async (_request, response) => {
  response.json({ items: await listServices() });
});

publicCatalogRoutes.get('/countries', (_request, response) => {
  response.json({ items: countries });
});
