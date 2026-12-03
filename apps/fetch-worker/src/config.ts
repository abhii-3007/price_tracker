import { z } from 'zod';
import { baseEnvSchema, parseEnv } from '@pricepulse/shared';
import { kafkaEnvSchema } from '@pricepulse/kafka';

export const fetchWorkerEnvSchema = baseEnvSchema.merge(kafkaEnvSchema).extend({
  SCRAPE_USER_AGENT: z.string().min(5).max(255).default('PricePulseBot/1.0'),
  SCRAPE_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(15_000),
  AMAZON_MIN_INTERVAL_MS: z.coerce.number().int().min(1_000).max(300_000).default(5_000),
  FLIPKART_MIN_INTERVAL_MS: z.coerce.number().int().min(1_000).max(300_000).default(5_000),
});

export type FetchWorkerConfig = z.infer<typeof fetchWorkerEnvSchema>;

export function loadFetchWorkerConfig(source: NodeJS.ProcessEnv = process.env): FetchWorkerConfig {
  return parseEnv(fetchWorkerEnvSchema, source);
}
