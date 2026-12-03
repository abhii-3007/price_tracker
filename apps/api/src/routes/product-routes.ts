import { Router, type RequestHandler } from 'express';
import {
  createProductBodySchema,
  historyQuerySchema,
  uuidParamSchema,
} from '@pricepulse/contracts';
import type { ProductController } from '../controllers/product-controller.js';
import { validateBody, validateParams, validateQuery } from '../validators/request-validators.js';

export function createProductRouter(
  controller: ProductController,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();

  router.get('/', controller.list);
  router.post('/', requireAdmin, validateBody(createProductBodySchema), controller.create);
  router.get(
    '/:id/history',
    validateParams(uuidParamSchema),
    validateQuery(historyQuerySchema),
    controller.getHistory,
  );
  router.post('/:id/refresh', requireAdmin, validateParams(uuidParamSchema), controller.refresh);
  router.delete('/:id', requireAdmin, validateParams(uuidParamSchema), controller.remove);

  return router;
}
