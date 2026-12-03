import { createLogger, loadEnvFileIfPresent, registerShutdownHandlers } from '@pricepulse/shared';
import { createEventProducer, ensureTopicsExist } from '@pricepulse/kafka';
import { loadFetchWorkerConfig } from './config.js';
import { createFetchConsumer } from './consumers/scrape-consumer.js';

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const config = loadFetchWorkerConfig();
  const logger = createLogger({
    service: 'fetch-worker',
    level: config.LOG_LEVEL,
    pretty: config.LOG_PRETTY,
    nodeEnv: config.NODE_ENV,
  });

  await ensureTopicsExist(config, logger);
  const producer = createEventProducer(config, logger);
  const consumer = createFetchConsumer(config, producer, logger);

  registerShutdownHandlers({
    logger,
    onShutdown: async () => {
      await consumer.stop();
      await producer.close();
    },
  });

  logger.info('Starting PricePulse fetch-worker');
  await consumer.start();
}

bootstrap().catch((error: unknown) => {
  console.error('Fatal error starting fetch-worker:', error);
  process.exit(1);
});
