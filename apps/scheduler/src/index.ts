import type { ResultSetHeader } from 'mysql2/promise';
import { z } from 'zod';
import { createEventEnvelope } from '@pricepulse/contracts';
import {
  closeMysqlPool,
  createMysqlPool,
  loadMysqlConfig,
  OutboxRepository,
  ProductRepository,
  withTransaction,
} from '@pricepulse/database';
import { TOPICS } from '@pricepulse/kafka';
import {
  baseEnvSchema,
  createLogger,
  loadEnvFileIfPresent,
  parseEnv,
  registerShutdownHandlers,
  sleep,
} from '@pricepulse/shared';

const schedulerEnvSchema = baseEnvSchema.extend({
  SCHEDULER_POLL_INTERVAL_MS: z.coerce.number().int().min(1_000).max(300_000).default(15_000),
});

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const env = parseEnv(schedulerEnvSchema);
  const mysqlConfig = loadMysqlConfig();
  const logger = createLogger({
    service: 'scheduler',
    level: env.LOG_LEVEL,
    pretty: env.LOG_PRETTY,
    nodeEnv: env.NODE_ENV,
  });

  const pool = createMysqlPool(mysqlConfig);
  const productRepo = new ProductRepository();
  const outboxRepo = new OutboxRepository();

  let running = true;
  registerShutdownHandlers({
    logger,
    onShutdown: async () => {
      running = false;
      await closeMysqlPool(pool);
    },
  });

  logger.info('Starting PricePulse scheduler');

  while (running) {
    try {
      await withTransaction(pool, async (conn) => {
        const dueProducts = await productRepo.findDueForCheck(conn, 25);
        for (const product of dueProducts) {
          const envelope = createEventEnvelope('price.check.requested', {
            productId: product.id,
            marketplace: product.marketplace,
            externalId: product.externalId,
            canonicalUrl: product.canonicalUrl,
            reason: 'scheduled_poll' as const,
          });

          await outboxRepo.insert(conn, {
            id: envelope.eventId,
            topic: TOPICS.SCRAPE_REQUESTED,
            partitionKey: product.id,
            eventType: envelope.eventType,
            payloadJson: JSON.stringify(envelope),
          });

          const nextCheckAt = new Date(Date.now() + product.checkIntervalSeconds * 1_000);
          await conn.execute<ResultSetHeader>(
            'UPDATE products SET next_check_at = ? WHERE id = ?',
            [nextCheckAt, product.id],
          );
        }
      });
    } catch (err) {
      logger.error({ err }, 'Scheduler poll cycle failed');
    }

    if (running) {
      await sleep(env.SCHEDULER_POLL_INTERVAL_MS);
    }
  }
}

bootstrap().catch((error: unknown) => {
  console.error('Fatal error starting scheduler:', error);
  process.exit(1);
});
