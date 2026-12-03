import { Router } from 'express';
import type { EventsController } from '../controllers/events-controller.js';

export function createEventsRouter(controller: EventsController): Router {
  const router = Router();
  router.get('/stream', controller.stream);
  return router;
}
