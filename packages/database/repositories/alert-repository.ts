import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { AlertRecord, AlertRuleType, NotificationChannel } from '@pricepulse/contracts';
import type { MysqlPool } from '../pool.js';

type Queryable = MysqlPool | PoolConnection;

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

export interface CreateAlertParams {
  id: string;
  productId: string;
  ruleType: AlertRuleType;
  targetPricePaise: number | null;
  dropBps: number | null;
  channel: NotificationChannel;
  destination: string;
  cooldownMinutes: number;
}

export interface UpdateAlertParams {
  isActive?: boolean | undefined;
  targetPricePaise?: number | undefined;
  dropBps?: number | undefined;
  cooldownMinutes?: number | undefined;
}

export class AlertRepository {
  public async listAll(db: Queryable, productId?: string): Promise<AlertRecord[]> {
    if (productId) {
      const [rows] = await db.execute<AlertRow[]>(
        `SELECT id, product_id, rule_type, target_price_paise, drop_bps, channel,
                destination, cooldown_minutes, is_active, last_triggered_at, created_at
         FROM alerts
         WHERE product_id = ?
         ORDER BY created_at DESC`,
        [productId],
      );
      return rows.map(mapAlertRow);
    }

    const [rows] = await db.execute<AlertRow[]>(
      `SELECT id, product_id, rule_type, target_price_paise, drop_bps, channel,
              destination, cooldown_minutes, is_active, last_triggered_at, created_at
       FROM alerts
       ORDER BY created_at DESC`,
    );
    return rows.map(mapAlertRow);
  }

  public async findById(db: Queryable, id: string): Promise<AlertRecord | null> {
    const [rows] = await db.execute<AlertRow[]>(
      `SELECT id, product_id, rule_type, target_price_paise, drop_bps, channel,
              destination, cooldown_minutes, is_active, last_triggered_at, created_at
       FROM alerts
       WHERE id = ?
       LIMIT 1`,
      [id],
    );
    const first = rows[0];
    return first ? mapAlertRow(first) : null;
  }

  public async insert(db: Queryable, params: CreateAlertParams): Promise<void> {
    await db.execute<ResultSetHeader>(
      `INSERT INTO alerts (
         id, product_id, rule_type, target_price_paise, drop_bps,
         channel, destination, cooldown_minutes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.id,
        params.productId,
        params.ruleType,
        params.targetPricePaise,
        params.dropBps,
        params.channel,
        params.destination,
        params.cooldownMinutes,
      ],
    );
  }

  public async updateById(db: Queryable, id: string, patch: UpdateAlertParams): Promise<boolean> {
    const setClauses: string[] = [];
    const values: Array<string | number | boolean> = [];

    if (patch.isActive !== undefined) {
      setClauses.push('is_active = ?');
      values.push(patch.isActive);
    }
    if (patch.targetPricePaise !== undefined) {
      setClauses.push('target_price_paise = ?');
      values.push(patch.targetPricePaise);
    }
    if (patch.dropBps !== undefined) {
      setClauses.push('drop_bps = ?');
      values.push(patch.dropBps);
    }
    if (patch.cooldownMinutes !== undefined) {
      setClauses.push('cooldown_minutes = ?');
      values.push(patch.cooldownMinutes);
    }

    if (setClauses.length === 0) {
      return (await this.findById(db, id)) !== null;
    }

    values.push(id);
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE alerts SET ${setClauses.join(', ')} WHERE id = ?`,
      values,
    );
    return result.affectedRows > 0;
  }

  public async deleteById(db: Queryable, id: string): Promise<boolean> {
    const [result] = await db.execute<ResultSetHeader>('DELETE FROM alerts WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }
}
