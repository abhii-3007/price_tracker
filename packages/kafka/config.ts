import { z } from 'zod';
import { booleanFromEnvSchema, parseEnv } from '@pricepulse/shared';

export const kafkaEnvSchema = z.object({
  KAFKA_BROKERS: z
    .string()
    .min(1)
    .default('127.0.0.1:9092')
    .transform((raw) =>
      raw
        .split(',')
        .map((broker) => broker.trim())
        .filter(Boolean),
    ),
  KAFKA_CLIENT_ID: z.string().min(1).default('pricepulse'),
  KAFKA_GROUP_PREFIX: z.string().min(1).default('pricepulse'),
  KAFKA_SSL: booleanFromEnvSchema.default(false),
});

export type KafkaConfig = z.infer<typeof kafkaEnvSchema>;

export function loadKafkaConfig(source: NodeJS.ProcessEnv = process.env): KafkaConfig {
  return parseEnv(kafkaEnvSchema, source);
}
