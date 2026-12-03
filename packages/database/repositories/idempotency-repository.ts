import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import type { MysqlPool } from '../pool.js';

type Queryable = MysqlPool | PoolConnection;

export class IdempotencyRepository {
  /**
   * Attempts to claim an event ID for a consumer group inside the active transaction.
   * Returns true if this is the first time processing the event; false if already processed.
   */
  public async tryClaimEvent(
    db: Queryable,
    eventId: string,
    consumerGroup: string,
    topic: string,
  ): Promise<boolean> {
    const [result] = await db.execute<ResultSetHeader>(
      `INSERT IGNORE INTO processed_events (event_id, consumer_group, topic, processed_at)
       VALUES (?, ?, ?, UTC_TIMESTAMP(3))`,
      [eventId, consumerGroup, topic],
    );
    return result.affectedRows > 0;
  }
}
