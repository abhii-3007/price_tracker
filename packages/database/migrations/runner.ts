import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RowDataPacket } from 'mysql2/promise';
import type { AppLogger } from '@pricepulse/shared';
import type { MysqlPool } from '../pool.js';

interface MigrationRow extends RowDataPacket {
  version: string;
}

export function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0 && !stmt.startsWith('--'));
}

export async function runMigrations(
  pool: MysqlPool,
  logger: AppLogger,
  migrationsDir = dirname(fileURLToPath(import.meta.url)),
): Promise<string[]> {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) NOT NULL PRIMARY KEY,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  );

  const [rows] = await pool.query<MigrationRow[]>('SELECT version FROM schema_migrations');
  const appliedVersions = new Set(rows.map((row) => row.version));

  const files = (await readdir(migrationsDir))
    .filter((file) => /^\d+_.*\.sql$/i.test(file))
    .sort((a, b) => a.localeCompare(b));

  const newlyApplied: string[] = [];

  for (const file of files) {
    if (appliedVersions.has(file)) {
      continue;
    }

    const fullPath = join(migrationsDir, file);
    const content = await readFile(fullPath, 'utf8');
    const statements = splitSqlStatements(content);

    const conn = await pool.getConnection();
    try {
      for (const statement of statements) {
        await conn.query(statement);
      }
      await conn.execute('INSERT INTO schema_migrations (version) VALUES (?)', [file]);
      newlyApplied.push(file);
      logger.info(
        { version: file, statementCount: statements.length },
        'Applied database migration',
      );
    } finally {
      conn.release();
    }
  }

  return newlyApplied;
}
