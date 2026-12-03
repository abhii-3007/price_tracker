import type { ResultSetHeader } from 'mysql2/promise';
import { createEventEnvelope, priceFetchedEventSchema } from '@pricepulse/contracts';
import {
  closeMysqlPool,
  createMysqlPool,
  IdempotencyRepository,
  loadMysqlConfig,
  OutboxRepository,
  ProductRepository,
  withTransaction,
} from '@pricepulse/database';
import {
  createEventProducer,
  createManagedConsumer,
  ensureTopicsExist,
  loadKafkaConfig,
  TOPICS,
} from '@pricepulse/kafka';
import {
  baseEnvSchema,
  createLogger,
  loadEnvFileIfPresent,
  parseEnv,
  registerShutdownHandlers,
} from '@pricepulse/shared';

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const baseEnv = parseEnv(baseEnvSchema);
  const mysqlConfig = loadMysqlConfig();
  const kafkaConfig = loadKafkaConfig();
  const logger = createLogger({
    service: 'persistence-worker',
    level: baseEnv.LOG_LEVEL,
    pretty: baseEnv.LOG_PRETTY,
    nodeEnv: baseEnv.NODE_ENV,
  });

  const pool = createMysqlPool(mysqlConfig);
  await ensureTopicsExist(kafkaConfig, logger);
  const producer = createEventProducer(kafkaConfig, logger);

  const idempotencyRepo = new IdempotencyRepository();
  const productRepo = new ProductRepository();
  const outboxRepo = new OutboxRepository();
  const consumerGroup = `${kafkaConfig.KAFKA_GROUP_PREFIX}-persistence-worker`;

  const consumer = createManagedConsumer({
    kafkaConfig,
    groupSuffix: 'persistence-worker',
    topics: [TOPICS.PRICE_FETCHED],
    schema: priceFetchedEventSchema,
    logger,
    dlqProducer: producer,
    onMessage: async (event, topic) => {
      await withTransaction(pool, async (conn) => {
        const claimed = await idempotencyRepo.tryClaimEvent(
          conn,
          event.eventId,
          consumerGroup,
          topic,
        );
        if (!claimed) {
          logger.debug({ eventId: event.eventId }, 'Duplicate price.fetched event skipped');
          return;
        }

        const existing = await productRepo.findById(conn, event.payload.productId);
        if (!existing) {
          logger.warn(
            { productId: event.payload.productId },
            'Received price.fetched for deleted or unknown product',
          );
          return;
        }

        const capturedAt = new Date(event.payload.capturedAt);
        const [snapshotResult] = await conn.execute<ResultSetHeader>(
          `INSERT INTO price_snapshots (
             product_id, price_paise, mrp_paise, availability, status,
             extraction_method, http_status, captured_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            event.payload.productId,
            event.payload.pricePaise,
            event.payload.mrpPaise,
            event.payload.availability,
            event.payload.status,
            event.payload.extractionMethod,
            event.payload.httpStatus,
            capturedAt,
          ],
        );

        const nextTitle = event.payload.title ?? existing.title;
        const nextPrice =
          event.payload.status === 'live' ? event.payload.pricePaise : existing.currentPricePaise;
        const nextMrp =
          event.payload.status === 'live' ? event.payload.mrpPaise : existing.mrpPaise;
        const backoffSeconds =
          event.payload.status === 'blocked' || event.payload.status === 'rate_limited'
            ? existing.checkIntervalSeconds * 2
            : existing.checkIntervalSeconds;
        const nextCheckAt = new Date(Date.now() + backoffSeconds * 1_000);

        await conn.execute<ResultSetHeader>(
          `UPDATE products
           SET title = ?,
               image_url = COALESCE(?, image_url),
               current_price_paise = ?,
               mrp_paise = ?,
               availability = ?,
               last_status = ?,
               last_status_reason = ?,
               last_checked_at = ?,
               next_check_at = ?
           WHERE id = ?`,
          [
            nextTitle,
            event.payload.imageUrl,
            nextPrice,
            nextMrp,
            event.payload.availability,
            event.payload.status,
            event.payload.statusReason,
            capturedAt,
            nextCheckAt,
            existing.id,
          ],
        );

        const updatedEnvelope = createEventEnvelope(
          'price.updated',
          {
            productId: existing.id,
            snapshotId: snapshotResult.insertId,
            marketplace: existing.marketplace,
            title: nextTitle,
            canonicalUrl: existing.canonicalUrl,
            previousPricePaise: existing.currentPricePaise,
            currentPricePaise: nextPrice,
            mrpPaise: nextMrp,
            previousAvailability: existing.availability,
            availability: event.payload.availability,
            status: event.payload.status,
            statusReason: event.payload.statusReason,
            capturedAt: event.payload.capturedAt,
          },
          event.correlationId,
        );

        await outboxRepo.insert(conn, {
          id: updatedEnvelope.eventId,
          topic: TOPICS.PRICE_UPDATED,
          partitionKey: existing.id,
          eventType: updatedEnvelope.eventType,
          payloadJson: JSON.stringify(updatedEnvelope),
        });
      });
    },
  });

  registerShutdownHandlers({
    logger,
    onShutdown: async () => {
      await consumer.stop();
      await producer.close();
      await closeMysqlPool(pool);
    },
  });

  logger.info('Starting PricePulse persistence-worker');
  await consumer.start();
}

bootstrap().catch((error: unknown) => {
  console.error('Fatal error starting persistence-worker:', error);
  process.exit(1);
});
