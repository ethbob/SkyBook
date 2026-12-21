import { Router } from 'express';
import { createCatalogRouter, handleCatalogError, parseId } from '../catalog/crud.js';
import { createFlight, deleteFlight, findFlight, listFlights, updateFlight, updateFlightStatus } from './service.js';
import { flightSchema, flightStatusSchema } from './validation.js';

const router = Router();

router.patch('/:id/status', async (request, response) => {
  const id = parseId(request.params.id);
  if (id === null) {
    response.status(400).json({ message: 'Некорректный идентификатор' });
    return;
  }

  const result = flightStatusSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({ message: 'Укажите допустимый статус рейса', fieldErrors: result.error.flatten().fieldErrors });
    return;
  }

  const item = await updateFlightStatus(id, result.data.status);
  response.json({ item });
});

router.use(createCatalogRouter(flightSchema, flightSchema.partial(), {
  list: listFlights,
  find: findFlight,
  create: createFlight,
  update: updateFlight,
  remove: deleteFlight,
}));
router.use(handleCatalogError);

export const adminFlightRoutes = Router().use('/flights', router);
