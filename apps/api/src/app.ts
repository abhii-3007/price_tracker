import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { deliveriesQuerySchema, testNotificationBodySchema } from '@pricepulse/contracts';
import { NotFoundError, type AppLogger } from '@pricepulse/shared';
import type { ApiConfig } from './config/env.js';
import { AlertController } from './controllers/alert-controller.js';
import { EventsController } from './controllers/events-controller.js';
import { HealthController } from './controllers/health-controller.js';
import { ProductController } from './controllers/product-controller.js';
import { createAdminAuthMiddleware } from './middleware/auth.js';
import { createErrorHandlerMiddleware } from './middleware/error-handler.js';
import { createRequestLoggerMiddleware } from './middleware/request-logger.js';
import type { MysqlPool } from './repositories/index.js';
import { createAlertRouter } from './routes/alert-routes.js';
import { createEventsRouter } from './routes/events-routes.js';
import { createHealthRouter } from './routes/health-routes.js';
import { createProductRouter } from './routes/product-routes.js';
import { AlertService } from './services/alert-service.js';
import { NotificationTestService } from './services/notification-test-service.js';
import { ProductService } from './services/product-service.js';
import { SseHub } from './services/sse-hub.js';
import { validateBody, validateQuery } from './validators/request-validators.js';

export interface CreateAppDependencies {
  config: ApiConfig;
  logger: AppLogger;
  pool: MysqlPool | null;
  sseHub?: SseHub | undefined;
}

export function createApp(deps: CreateAppDependencies): Express {
  const app = express();
  const sseHub = deps.sseHub ?? new SseHub(deps.logger);
  const requireAdmin = createAdminAuthMiddleware(deps.config.ADMIN_API_TOKEN);
  const notificationTestService = new NotificationTestService(deps.config);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: deps.config.CORS_ORIGIN,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    }),
  );
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: '64kb' }));
  app.use(createRequestLoggerMiddleware(deps.logger));

  const healthController = new HealthController(deps.pool);
  app.use('/api/v1/health', createHealthRouter(healthController));

  const eventsController = new EventsController(sseHub);
  app.use('/api/v1/events', createEventsRouter(eventsController));

  app.post(
    '/api/v1/notifications/test',
    requireAdmin,
    validateBody(testNotificationBodySchema),
    async (req, res) => {
      const body = res.locals['validatedBody'] as Parameters<
        NotificationTestService['sendTest']
      >[0];
      const result = await notificationTestService.sendTest(body);
      res.status(200).json({ data: result });
    },
  );

  if (deps.pool) {
    const productService = new ProductService(
      deps.pool,
      deps.config.DEFAULT_CHECK_INTERVAL_SECONDS,
    );
    const productController = new ProductController(productService);
    app.use('/api/v1/products', createProductRouter(productController, requireAdmin));

    const alertService = new AlertService(deps.pool);
    const alertController = new AlertController(alertService, notificationTestService);
    app.use('/api/v1/alerts', createAlertRouter(alertController, requireAdmin));
    app.get(
      '/api/v1/deliveries',
      validateQuery(deliveriesQuerySchema),
      alertController.listDeliveries,
    );
  }

  app.use((req, _res, next) => {
    next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
  });

  app.use(createErrorHandlerMiddleware(deps.logger, deps.config.NODE_ENV));

  return app;
}
