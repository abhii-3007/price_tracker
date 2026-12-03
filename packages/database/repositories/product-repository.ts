import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type {
  Availability,
  Marketplace,
  PriceSnapshotRecord,
  ProductRecord,
  ProductStatus,
  SnapshotStatus,
  ExtractionMethod,
} from '@pricepulse/contracts';
import type { MysqlPool } from '../pool.js';

type Queryable = MysqlPool | PoolConnection;

interface ProductRow extends RowDataPacket {
  id: string;
  marketplace: Marketplace;
  external_id: string;
  canonical_url: string;
  title: string;
  image_url: string | null;
  currency: 'INR';
  current_price_paise: number | null;
  mrp_paise: number | null;
  availability: Availability;
  last_status: ProductStatus;
  last_status_reason: string | null;
  check_interval_seconds: number;
  next_check_at: Date;
  last_checked_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface SnapshotRow extends RowDataPacket {
  id: number;
  product_id: string;
  price_paise: number | null;
  mrp_paise: number | null;
  availability: Availability;
  status: SnapshotStatus;
  extraction_method: ExtractionMethod;
  http_status: number | null;
  captured_at: Date;
}

function mapProductRow(row: ProductRow): ProductRecord {
  return {
    id: row.id,
    marketplace: row.marketplace,
    externalId: row.external_id,
    canonicalUrl: row.canonical_url,
    title: row.title,
    imageUrl: row.image_url,
    currency: row.currency,
    currentPricePaise: row.current_price_paise,
    mrpPaise: row.mrp_paise,
    availability: row.availability,
    lastStatus: row.last_status,
    lastStatusReason: row.last_status_reason,
    checkIntervalSeconds: row.check_interval_seconds,
    nextCheckAt: row.next_check_at,
    lastCheckedAt: row.last_checked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSnapshotRow(row: SnapshotRow): PriceSnapshotRecord {
  return {
    id: row.id,
    productId: row.product_id,
    pricePaise: row.price_paise,
    mrpPaise: row.mrp_paise,
    availability: row.availability,
    status: row.status,
    extractionMethod: row.extraction_method,
    httpStatus: row.http_status,
    capturedAt: row.captured_at,
  };
}

export interface CreateProductParams {
  id: string;
  marketplace: Marketplace;
  externalId: string;
  canonicalUrl: string;
  title: string;
  checkIntervalSeconds: number;
}

export class ProductRepository {
  public async listAll(db: Queryable): Promise<ProductRecord[]> {
    const [rows] = await db.execute<ProductRow[]>(
      `SELECT id, marketplace, external_id, canonical_url, title, image_url, currency,
              current_price_paise, mrp_paise, availability, last_status, last_status_reason,
              check_interval_seconds, next_check_at, last_checked_at, created_at, updated_at
       FROM products
       ORDER BY created_at DESC`,
    );
    return rows.map(mapProductRow);
  }

  public async findById(db: Queryable, id: string): Promise<ProductRecord | null> {
    const [rows] = await db.execute<ProductRow[]>(
      `SELECT id, marketplace, external_id, canonical_url, title, image_url, currency,
              current_price_paise, mrp_paise, availability, last_status, last_status_reason,
              check_interval_seconds, next_check_at, last_checked_at, created_at, updated_at
       FROM products
       WHERE id = ?
       LIMIT 1`,
      [id],
    );
    const first = rows[0];
    return first ? mapProductRow(first) : null;
  }

  public async findDueForCheck(db: Queryable, limit: number): Promise<ProductRecord[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
    const [rows] = await db.execute<ProductRow[]>(
      `SELECT id, marketplace, external_id, canonical_url, title, image_url, currency,
              current_price_paise, mrp_paise, availability, last_status, last_status_reason,
              check_interval_seconds, next_check_at, last_checked_at, created_at, updated_at
       FROM products
       WHERE next_check_at <= UTC_TIMESTAMP(3)
       ORDER BY next_check_at ASC
       LIMIT ?`,
      [safeLimit],
    );
    return rows.map(mapProductRow);
  }

  public async insert(db: Queryable, params: CreateProductParams): Promise<void> {
    await db.execute<ResultSetHeader>(
      `INSERT INTO products (
         id, marketplace, external_id, canonical_url, title, check_interval_seconds, next_check_at
       ) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`,
      [
        params.id,
        params.marketplace,
        params.externalId,
        params.canonicalUrl,
        params.title,
        params.checkIntervalSeconds,
      ],
    );
  }

  public async deleteById(db: Queryable, id: string): Promise<boolean> {
    const [result] = await db.execute<ResultSetHeader>('DELETE FROM products WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  public async listSnapshots(
    db: Queryable,
    productId: string,
    sinceDate: Date | null,
  ): Promise<PriceSnapshotRecord[]> {
    if (sinceDate) {
      const [rows] = await db.execute<SnapshotRow[]>(
        `SELECT id, product_id, price_paise, mrp_paise, availability, status,
                extraction_method, http_status, captured_at
         FROM price_snapshots
         WHERE product_id = ? AND captured_at >= ?
         ORDER BY captured_at ASC`,
        [productId, sinceDate],
      );
      return rows.map(mapSnapshotRow);
    }

    const [rows] = await db.execute<SnapshotRow[]>(
      `SELECT id, product_id, price_paise, mrp_paise, availability, status,
              extraction_method, http_status, captured_at
       FROM price_snapshots
       WHERE product_id = ?
       ORDER BY captured_at ASC`,
      [productId],
    );
    return rows.map(mapSnapshotRow);
  }
}
