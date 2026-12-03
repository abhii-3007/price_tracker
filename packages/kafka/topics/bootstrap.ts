import { Admin } from '@platformatic/kafka';
import type { AppLogger } from '@pricepulse/shared';
import type { KafkaConfig } from '../config.js';
import { TOPIC_DEFINITIONS } from './topics.js';

export async function ensureTopicsExist(config: KafkaConfig, logger: AppLogger): Promise<void> {
  const admin = new Admin({
    clientId: `${config.KAFKA_CLIENT_ID}-admin`,
    bootstrapBrokers: config.KAFKA_BROKERS,
  });

  try {
    const existingTopics = new Set(await admin.listTopics());
    const missing = TOPIC_DEFINITIONS.filter((def) => !existingTopics.has(def.topic));

    if (missing.length === 0) {
      logger.debug('All Kafka topics already exist');
      return;
    }

    await admin.createTopics({
      topics: missing.map((def) => def.topic),
      partitions: 3,
      replicas: 1,
    });
    logger.info({ createdTopics: missing.map((m) => m.topic) }, 'Created missing Kafka topics');
  } finally {
    await admin.close();
  }
}
