import { Router, type RequestHandler } from 'express';
import {
  alertsQuerySchema,
  createAlertBodySchema,
  updateAlertBodySchema,
  uuidParamSchema,
} from '@pricepulse/contracts';
import type { AlertController } from '../controllers/alert-controller.js';
import { validateBody, validateParams, validateQuery } from '../validators/request-validators.js';

export function createAlertRouter(
  controller: AlertController,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();

  router.get('/', validateQuery(alertsQuerySchema), controller.list);
  router.post('/', requireAdmin, validateBody(createAlertBodySchema), controller.create);
  router.patch(
    '/:id',
    requireAdmin,
    validateParams(uuidParamSchema),
    validateBody(updateAlertBodySchema),
    controller.update,
  );
  router.delete('/:id', requireAdmin, validateParams(uuidParamSchema), controller.remove);

  return router;
}
