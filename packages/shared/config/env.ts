import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { ValidationError } from '../errors/app-error.js';

export const nodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');
export const logLevelSchema = z
  .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  .default('info');

export const booleanFromEnvSchema = z.union([z.boolean(), z.string()]).transform((value, ctx) => {
  if (typeof value === 'boolean') return value;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === '') {
    return false;
  }
  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    message: `Invalid boolean environment value: "${value}"`,
  });
  return z.NEVER;
});

export const baseEnvSchema = z.object({
  NODE_ENV: nodeEnvSchema,
  LOG_LEVEL: logLevelSchema,
  LOG_PRETTY: booleanFromEnvSchema.default(false),
});

export type BaseEnv = z.infer<typeof baseEnvSchema>;

/**
 * Loads a `.env` file using Node.js's built-in `process.loadEnvFile` if present.
 * Existing process environment variables are preserved unless absent.
 */
export function loadEnvFileIfPresent(envPath = resolve(process.cwd(), '.env')): void {
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

/**
 * Parses and validates environment variables against a Zod schema.
 * Throws a typed ValidationError with field-level messages without echoing secret values.
 */
export function parseEnv<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  source: NodeJS.ProcessEnv = process.env,
): z.infer<TSchema> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.join('.') || '(root)',
      message: issue.message,
    }));
    throw new ValidationError('Invalid environment configuration', { issues });
  }
  return result.data;
}
