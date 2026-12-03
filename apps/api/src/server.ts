import { createServer } from 'node:http';
import { createLogger, loadEnvFileIfPresent, registerShutdownHandlers } from '@pricepulse/shared';
import { closeMysqlPool, createMysqlPool } from '@pricepulse/database';
import { loadApiConfig } from './config/env.js';
import { createApp } from './app.js';
import { KafkaSseBridge } from './services/kafka-sse-bridge.js';
import { SseHub } from './services/sse-hub.js';

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const config = loadApiConfig();
  const logger = createLogger({
    service: 'api',
    level: config.LOG_LEVEL,
    pretty: config.LOG_PRETTY,
    nodeEnv: config.NODE_ENV,
  });

  const pool = createMysqlPool(config);
  const sseHub = new SseHub(logger);
  sseHub.start();

  const kafkaSseBridge = new KafkaSseBridge(config, sseHub, logger);
  kafkaSseBridge.start();

  const app = createApp({ config, logger, pool, sseHub });
  const server = createServer(app);

  registerShutdownHandlers({
    logger,
    onShutdown: async () => {
      sseHub.closeAll();
      await kafkaSseBridge.stop();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      await closeMysqlPool(pool);
    },
  });

  await new Promise<void>((resolve) => {
    server.listen(config.API_PORT, config.API_HOST, () => {
      logger.info({ host: config.API_HOST, port: config.API_PORT }, 'PricePulse API listening');
      resolve();
    });
  });
}

bootstrap().catch((error: unknown) => {
  console.error('Fatal error starting PricePulse API:', error);
  process.exit(1);
});
