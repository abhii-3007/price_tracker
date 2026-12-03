import { Producer, stringSerializers } from '@platformatic/kafka';
import type { AppLogger } from '@pricepulse/shared';
import type { KafkaConfig } from '../config.js';
import type { TopicName } from '../topics/topics.js';

export interface EventProducer {
  publish: (topic: TopicName, key: string, payloadJson: string) => Promise<void>;
  close: () => Promise<void>;
}

export function createEventProducer(config: KafkaConfig, logger: AppLogger): EventProducer {
  const producer = new Producer<string, string, string, string>({
    clientId: config.KAFKA_CLIENT_ID,
    bootstrapBrokers: config.KAFKA_BROKERS,
    serializers: stringSerializers,
    idempotent: true,
    acks: -1,
    autocreateTopics: false,
  });

  return {
    publish: async (topic: TopicName, key: string, payloadJson: string): Promise<void> => {
      await producer.send({
        messages: [
          {
            topic,
            key,
            value: payloadJson,
          },
        ],
      });
      logger.debug({ topic, key }, 'Published Kafka event');
    },
    close: async (): Promise<void> => {
      await producer.close();
    },
  };
}
