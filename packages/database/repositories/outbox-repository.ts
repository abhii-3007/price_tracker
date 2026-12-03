import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { MysqlPool } from '../pool.js';

type Queryable = MysqlPool | PoolConnection;

export interface InsertOutboxEventParams {
  id: string;
  topic: string;
  partitionKey: string;
  eventType: string;
  payloadJson: string;
}

interface OutboxRow extends RowDataPacket {
  id: string;
  topic: string;
  partition_key: string;
  event_type: string;
  payload_json: string;
  attempt_count: number;
}

export class OutboxRepository {
  public async insert(db: Queryable, params: InsertOutboxEventParams): Promise<void> {
    await db.execute<ResultSetHeader>(
      `INSERT INTO outbox_events (id, topic, partition_key, event_type, payload_json, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [params.id, params.topic, params.partitionKey, params.eventType, params.payloadJson],
    );
  }

  public async fetchPendingBatch(db: Queryable, limit: number): Promise<OutboxRow[]> {
    const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit)));
    const [rows] = await db.execute<OutboxRow[]>(
      `SELECT id, topic, partition_key, event_type, CAST(payload_json AS CHAR) AS payload_json, attempt_count
       FROM outbox_events
       WHERE status = 'pending'
       ORDER BY created_at ASC
       LIMIT ?`,
      [safeLimit],
    );
    return rows;
  }

  public async markPublished(db: Queryable, id: string): Promise<void> {
    await db.execute<ResultSetHeader>(
      `UPDATE outbox_events
       SET status = 'published', published_at = UTC_TIMESTAMP(3), last_error = NULL
       WHERE id = ?`,
      [id],
    );
  }

  public async markAttemptFailed(
    db: Queryable,
    id: string,
    errorMessage: string,
    maxAttempts = 10,
  ): Promise<void> {
    await db.execute<ResultSetHeader>(
      `UPDATE outbox_events
       SET attempt_count = attempt_count + 1,
           last_error = ?,
           status = IF(attempt_count + 1 >= ?, 'failed', 'pending')
       WHERE id = ?`,
      [errorMessage.slice(0, 500), maxAttempts, id],
    );
  }
}
