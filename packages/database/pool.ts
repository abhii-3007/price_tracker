import { createPool, type Pool, type PoolConnection } from 'mysql2/promise';
import { DatabaseError } from '@pricepulse/shared';
import type { MysqlConfig } from './config.js';

export type MysqlPool = Pool;
export type MysqlConnection = PoolConnection;

export function createMysqlPool(config: MysqlConfig): MysqlPool {
  return createPool({
    host: config.MYSQL_HOST,
    port: config.MYSQL_PORT,
    database: config.MYSQL_DATABASE,
    user: config.MYSQL_USER,
    password: config.MYSQL_PASSWORD,
    connectionLimit: config.MYSQL_CONNECTION_LIMIT,
    waitForConnections: true,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    supportBigNumbers: false,
    timezone: 'Z',
    multipleStatements: false,
  });
}

export async function checkMysqlHealth(pool: MysqlPool): Promise<void> {
  try {
    await pool.query('SELECT 1 AS ok');
  } catch (error) {
    throw new DatabaseError('MySQL health check failed', undefined, error);
  }
}

export async function withTransaction<T>(
  pool: MysqlPool,
  fn: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // Preserve original transaction error
    }
    throw error;
  } finally {
    conn.release();
  }
}

export async function closeMysqlPool(pool: MysqlPool): Promise<void> {
  await pool.end();
}
