import { z } from 'zod';
import { parseEnv } from '@pricepulse/shared';

export const mysqlEnvSchema = z.object({
  MYSQL_HOST: z.string().min(1).default('127.0.0.1'),
  MYSQL_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  MYSQL_DATABASE: z.string().min(1).default('pricepulse'),
  MYSQL_USER: z.string().min(1).default('pricepulse'),
  MYSQL_PASSWORD: z.string().min(1),
  MYSQL_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
});

export type MysqlConfig = z.infer<typeof mysqlEnvSchema>;

export function loadMysqlConfig(source: NodeJS.ProcessEnv = process.env): MysqlConfig {
  return parseEnv(mysqlEnvSchema, source);
}
