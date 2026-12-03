import { z } from 'zod';
import { baseEnvSchema, booleanFromEnvSchema, parseEnv } from '@pricepulse/shared';
import { mysqlEnvSchema } from '@pricepulse/database';
import { kafkaEnvSchema } from '@pricepulse/kafka';

export const apiEnvSchema = baseEnvSchema
  .merge(mysqlEnvSchema)
  .merge(kafkaEnvSchema)
  .extend({
    API_HOST: z.string().min(1).default('0.0.0.0'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    CORS_ORIGIN: z
      .string()
      .min(1)
      .default('http://localhost:5173')
      .transform((raw) =>
        raw
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    ADMIN_API_TOKEN: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    DEFAULT_CHECK_INTERVAL_SECONDS: z.coerce.number().int().min(300).max(86_400).default(900),
    TELEGRAM_BOT_TOKEN: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: booleanFromEnvSchema.default(false),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.string().default('alerts@pricepulse.local'),
  });

export type ApiConfig = z.infer<typeof apiEnvSchema>;

export function loadApiConfig(source: NodeJS.ProcessEnv = process.env): ApiConfig {
  return parseEnv(apiEnvSchema, source);
}
