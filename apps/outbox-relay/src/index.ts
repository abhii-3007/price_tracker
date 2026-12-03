import { z } from 'zod';
import {
  closeMysqlPool,
  createMysqlPool,
  loadMysqlConfig,
  OutboxRepository,
} from '@pricepulse/database';
import {
  createEventProducer,
  ensureTopicsExist,
  loadKafkaConfig,
  type TopicName,
} from '@pricepulse/kafka';
import {
  baseEnvSchema,
  createLogger,
  loadEnvFileIfPresent,
  parseEnv,
  registerShutdownHandlers,
  sleep,
} from '@pricepulse/shared';

const outboxEnvSchema = baseEnvSchema.extend({
  OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().min(100).max(60_000).default(1_000),
  OUTBOX_BATCH_SIZE: z.coerce.number().int().min(1).max(200).default(50),
});

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const env = parseEnv(outboxEnvSchema);
  const mysqlConfig = loadMysqlConfig();
  const kafkaConfig = loadKafkaConfig();
  const logger = createLogger({
    service: 'outbox-relay',
    level: env.LOG_LEVEL,
    pretty: env.LOG_PRETTY,
    nodeEnv: env.NODE_ENV,
  });

  const pool = createMysqlPool(mysqlConfig);
  await ensureTopicsExist(kafkaConfig, logger);
  const producer = createEventProducer(kafkaConfig, logger);
  const outboxRepo = new OutboxRepository();

  let running = true;
  registerShutdownHandlers({
    logger,
    onShutdown: async () => {
      running = false;
      await producer.close();
      await closeMysqlPool(pool);
    },
  });

  logger.info('Starting PricePulse outbox-relay');

  while (running) {
    try {
      const batch = await outboxRepo.fetchPendingBatch(pool, env.OUTBOX_BATCH_SIZE);
      for (const row of batch) {
        if (!running) break;
        try {
          await producer.publish(row.topic as TopicName, row.partition_key, row.payload_json);
          await outboxRepo.markPublished(pool, row.id);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Outbox publish failed';
          logger.error({ err, outboxId: row.id, topic: row.topic }, 'Failed to publish outbox row');
          await outboxRepo.markAttemptFailed(pool, row.id, message);
        }
      }
    } catch (err) {
      logger.error({ err }, 'Outbox relay poll cycle failed');
    }

    if (running) {
      await sleep(env.OUTBOX_POLL_INTERVAL_MS);
    }
  }
}

bootstrap().catch((error: unknown) => {
  console.error('Fatal error starting outbox-relay:', error);
  process.exit(1);
});
