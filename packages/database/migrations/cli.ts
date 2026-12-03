import { baseEnvSchema, createLogger, loadEnvFileIfPresent, parseEnv } from '@pricepulse/shared';
import { loadMysqlConfig } from '../config.js';
import { closeMysqlPool, createMysqlPool } from '../pool.js';
import { runMigrations } from './runner.js';

async function main(): Promise<void> {
  loadEnvFileIfPresent();
  const baseEnv = parseEnv(baseEnvSchema);
  const mysqlConfig = loadMysqlConfig();
  const logger = createLogger({
    service: 'db-migrate',
    level: baseEnv.LOG_LEVEL,
    pretty: baseEnv.LOG_PRETTY,
    nodeEnv: baseEnv.NODE_ENV,
  });

  const pool = createMysqlPool(mysqlConfig);
  try {
    const applied = await runMigrations(pool, logger);
    logger.info({ appliedCount: applied.length, applied }, 'Database migration check complete');
  } finally {
    await closeMysqlPool(pool);
  }
}

main().catch((error: unknown) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
