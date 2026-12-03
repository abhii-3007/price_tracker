import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import type {
  DeliveryStatus,
  NotificationChannel,
  NotificationDeliveryRecord,
} from '@pricepulse/contracts';
import type { MysqlPool } from '../pool.js';

type Queryable = MysqlPool | PoolConnection;

export interface DeliveryWithContext extends NotificationDeliveryRecord {
  productId: string;
  productTitle: string;
  destination: string;
}

interface DeliveryRow extends RowDataPacket {
  id: string;
  alert_id: string;
  event_id: string;
  snapshot_id: number;
  channel: NotificationChannel;
  status: DeliveryStatus;
  provider_message_id: string | null;
  error_message: string | null;
  attempt_count: number;
  created_at: Date;
  sent_at: Date | null;
  product_id: string;
  product_title: string;
  destination: string;
}

export class DeliveryRepository {
  public async listRecent(db: Queryable, limit = 50): Promise<DeliveryWithContext[]> {
    const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit)));
    const [rows] = await db.execute<DeliveryRow[]>(
      `SELECT d.id, d.alert_id, d.event_id, d.snapshot_id, d.channel, d.status,
              d.provider_message_id, d.error_message, d.attempt_count, d.created_at, d.sent_at,
              a.product_id, p.title AS product_title, a.destination
       FROM notification_deliveries d
       INNER JOIN alerts a ON a.id = d.alert_id
       INNER JOIN products p ON p.id = a.product_id
       ORDER BY d.created_at DESC
       LIMIT ?`,
      [safeLimit],
    );

    return rows.map((row) => ({
      id: row.id,
      alertId: row.alert_id,
      eventId: row.event_id,
      snapshotId: row.snapshot_id,
      channel: row.channel,
      status: row.status,
      providerMessageId: row.provider_message_id,
      errorMessage: row.error_message,
      attemptCount: row.attempt_count,
      createdAt: row.created_at,
      sentAt: row.sent_at,
      productId: row.product_id,
      productTitle: row.product_title,
      destination: row.destination,
    }));
  }
}
