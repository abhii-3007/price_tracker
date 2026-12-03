import { randomUUID } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import {
  createEventEnvelope,
  priceUpdatedEventSchema,
  type AlertRecord,
  type AlertRuleType,
  type NotificationChannel,
} from '@pricepulse/contracts';
import {
  closeMysqlPool,
  createMysqlPool,
  IdempotencyRepository,
  loadMysqlConfig,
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
  booleanFromEnvSchema,
  createLogger,
  formatInrFromPaise,
  loadEnvFileIfPresent,
  parseEnv,
  registerShutdownHandlers,
} from '@pricepulse/shared';
import { shouldTriggerAlert } from './evaluator.js';

const notificationEnvSchema = baseEnvSchema.extend({
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: booleanFromEnvSchema.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('alerts@pricepulse.local'),
});

interface AlertRow extends RowDataPacket {
  id: string;
  product_id: string;
  rule_type: AlertRuleType;
  target_price_paise: number | null;
  drop_bps: number | null;
  channel: NotificationChannel;
  destination: string;
  cooldown_minutes: number;
  is_active: number;
  last_triggered_at: Date | null;
  created_at: Date;
}

function mapAlertRow(row: AlertRow): AlertRecord {
  return {
    id: row.id,
    productId: row.product_id,
    ruleType: row.rule_type,
    targetPricePaise: row.target_price_paise,
    dropBps: row.drop_bps,
    channel: row.channel,
    destination: row.destination,
    cooldownMinutes: row.cooldown_minutes,
    isActive: Boolean(row.is_active),
    lastTriggeredAt: row.last_triggered_at,
    createdAt: row.created_at,
  };
}

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const env = parseEnv(notificationEnvSchema);
  const mysqlConfig = loadMysqlConfig();
  const kafkaConfig = loadKafkaConfig();
  const logger = createLogger({
    service: 'notification-worker',
    level: env.LOG_LEVEL,
    pretty: env.LOG_PRETTY,
    nodeEnv: env.NODE_ENV,
  });

  const pool = createMysqlPool(mysqlConfig);
  await ensureTopicsExist(kafkaConfig, logger);
  const producer = createEventProducer(kafkaConfig, logger);
  const idempotencyRepo = new IdempotencyRepository();
  const consumerGroup = `${kafkaConfig.KAFKA_GROUP_PREFIX}-notification-worker`;

  const smtpTransporter =
    env.SMTP_HOST && env.SMTP_HOST.trim().length > 0
      ? nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_SECURE,
          ...(env.SMTP_USER && env.SMTP_PASS
            ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
            : {}),
        })
      : null;

  const consumer = createManagedConsumer({
    kafkaConfig,
    groupSuffix: 'notification-worker',
    topics: [TOPICS.PRICE_UPDATED],
    schema: priceUpdatedEventSchema,
    logger,
    dlqProducer: producer,
    onMessage: async (event, topic) => {
      const triggeredAlerts: AlertRecord[] = [];

      await withTransaction(pool, async (conn) => {
        const claimed = await idempotencyRepo.tryClaimEvent(
          conn,
          event.eventId,
          consumerGroup,
          topic,
        );
        if (!claimed) return;

        const [rows] = await conn.execute<AlertRow[]>(
          `SELECT id, product_id, rule_type, target_price_paise, drop_bps, channel,
                  destination, cooldown_minutes, is_active, last_triggered_at, created_at
           FROM alerts
           WHERE product_id = ? AND is_active = TRUE`,
          [event.payload.productId],
        );

        const now = new Date();
        for (const row of rows) {
          const alert = mapAlertRow(row);
          if (!shouldTriggerAlert(alert, event.payload, now)) continue;

          const deliveryId = randomUUID();
          const [insertResult] = await conn.execute<ResultSetHeader>(
            `INSERT IGNORE INTO notification_deliveries (
               id, alert_id, event_id, snapshot_id, channel, status
             ) VALUES (?, ?, ?, ?, ?, 'pending')`,
            [deliveryId, alert.id, event.eventId, event.payload.snapshotId, alert.channel],
          );

          if (insertResult.affectedRows > 0) {
            await conn.execute<ResultSetHeader>(
              'UPDATE alerts SET last_triggered_at = ? WHERE id = ?',
              [now, alert.id],
            );
            triggeredAlerts.push(alert);
          }
        }
      });

      const formattedPrice =
        event.payload.currentPricePaise !== null
          ? formatInrFromPaise(event.payload.currentPricePaise)
          : 'Unavailable';
      const summaryText = `PricePulse Alert: ${event.payload.title} is now ${formattedPrice} (${event.payload.canonicalUrl})`;

      for (const alert of triggeredAlerts) {
        try {
          let providerMessageId: string | null = null;
          if (alert.channel === 'telegram') {
            if (!env.TELEGRAM_BOT_TOKEN) {
              throw new Error('TELEGRAM_BOT_TOKEN is not configured');
            }
            const response = await fetch(
              `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  chat_id: alert.destination,
                  text: summaryText,
                  disable_web_page_preview: false,
                }),
              },
            );
            if (!response.ok) {
              throw new Error(`Telegram API returned HTTP ${String(response.status)}`);
            }
            const body = (await response.json()) as { result?: { message_id?: number } };
            providerMessageId =
              body.result?.message_id !== undefined ? String(body.result.message_id) : null;
          } else {
            if (!smtpTransporter) {
              throw new Error('SMTP_HOST is not configured');
            }
            const info = await smtpTransporter.sendMail({
              from: env.SMTP_FROM,
              to: alert.destination,
              subject: `PricePulse Alert: ${event.payload.title}`,
              text: summaryText,
            });
            providerMessageId = info.messageId;
          }

          await pool.execute<ResultSetHeader>(
            `UPDATE notification_deliveries
             SET status = 'sent', provider_message_id = ?, sent_at = UTC_TIMESTAMP(3)
             WHERE alert_id = ? AND event_id = ?`,
            [providerMessageId, alert.id, event.eventId],
          );

          const alertEnvelope = createEventEnvelope(
            'alert.triggered',
            {
              alertId: alert.id,
              productId: event.payload.productId,
              snapshotId: event.payload.snapshotId,
              channel: alert.channel,
              title: event.payload.title,
              canonicalUrl: event.payload.canonicalUrl,
              currentPricePaise: event.payload.currentPricePaise,
              capturedAt: event.payload.capturedAt,
            },
            event.correlationId,
          );
          await producer.publish(
            TOPICS.ALERT_TRIGGERED,
            event.payload.productId,
            JSON.stringify(alertEnvelope),
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Notification delivery failed';
          logger.error({ err, alertId: alert.id, channel: alert.channel }, 'Delivery failed');
          await pool.execute<ResultSetHeader>(
            `UPDATE notification_deliveries
             SET status = 'failed', error_message = ?
             WHERE alert_id = ? AND event_id = ?`,
            [message.slice(0, 500), alert.id, event.eventId],
          );
        }
      }
    },
  });

  registerShutdownHandlers({
    logger,
    onShutdown: async () => {
      await consumer.stop();
      await producer.close();
      smtpTransporter?.close();
      await closeMysqlPool(pool);
    },
  });

  logger.info('Starting PricePulse notification-worker');
  await consumer.start();
}

bootstrap().catch((error: unknown) => {
  console.error('Fatal error starting notification-worker:', error);
  process.exit(1);
});
