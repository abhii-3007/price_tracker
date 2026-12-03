import {
  Consumer,
  MessagesStreamFallbackModes,
  MessagesStreamModes,
  stringDeserializers,
  type MessagesStream,
} from '@platformatic/kafka';
import type { z } from 'zod';
import { createEventEnvelope } from '@pricepulse/contracts';
import { computeBackoffMs, sleep, type AppLogger } from '@pricepulse/shared';
import type { KafkaConfig } from '../config.js';
import type { EventProducer } from '../producers/event-producer.js';
import { TOPICS, type TopicName } from '../topics/topics.js';

export interface IdempotentConsumerOptions<TSchema extends z.ZodTypeAny> {
  kafkaConfig: KafkaConfig;
  groupSuffix: string;
  topics: TopicName[];
  schema: TSchema;
  logger: AppLogger;
  dlqProducer: EventProducer;
  maxRetries?: number | undefined;
  onMessage: (event: z.infer<TSchema>, topic: string) => Promise<void>;
}

export interface ManagedConsumer {
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

export function createManagedConsumer<TSchema extends z.ZodTypeAny>(
  options: IdempotentConsumerOptions<TSchema>,
): ManagedConsumer {
  const groupId = `${options.kafkaConfig.KAFKA_GROUP_PREFIX}-${options.groupSuffix}`;
  const maxRetries = options.maxRetries ?? 3;

  const consumer = new Consumer<string, string, string, string>({
    clientId: `${options.kafkaConfig.KAFKA_CLIENT_ID}-${options.groupSuffix}`,
    bootstrapBrokers: options.kafkaConfig.KAFKA_BROKERS,
    groupId,
    deserializers: stringDeserializers,
    autocommit: false,
  });

  let stream: MessagesStream<string, string, string, string> | null = null;
  let running = false;

  const sendToDlq = async (
    originalTopic: string,
    rawPayload: string,
    errorMessage: string,
    attempts: number,
  ): Promise<void> => {
    const dlqEnvelope = createEventEnvelope('dlq.message', {
      originalTopic,
      consumerGroup: groupId,
      rawPayload: rawPayload.slice(0, 10_000),
      errorMessage: errorMessage.slice(0, 1_000),
      attempts,
      failedAt: new Date().toISOString(),
    });
    await options.dlqProducer.publish(TOPICS.DLQ, dlqEnvelope.eventId, JSON.stringify(dlqEnvelope));
  };

  return {
    start: async (): Promise<void> => {
      running = true;
      stream = await consumer.consume({
        topics: options.topics,
        mode: MessagesStreamModes.COMMITTED,
        fallbackMode: MessagesStreamFallbackModes.EARLIEST,
        autocommit: false,
      });

      options.logger.info({ groupId, topics: options.topics }, 'Kafka consumer started');

      for await (const message of stream) {
        if (!running) break;

        const rawValue = typeof message.value === 'string' ? message.value : '';
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawValue);
        } catch (err) {
          options.logger.error(
            {
              err,
              topic: message.topic,
              partition: message.partition,
              offset: String(message.offset),
            },
            'Malformed JSON in Kafka message; routing to DLQ',
          );
          await sendToDlq(message.topic, rawValue, 'Malformed JSON payload', 0);
          await message.commit();
          continue;
        }

        const validation = options.schema.safeParse(parsedJson);
        if (!validation.success) {
          options.logger.error(
            {
              topic: message.topic,
              partition: message.partition,
              offset: String(message.offset),
              issues: validation.error.issues,
            },
            'Kafka payload failed Zod schema validation; routing to DLQ',
          );
          await sendToDlq(message.topic, rawValue, 'Zod schema validation failed', 0);
          await message.commit();
          continue;
        }

        let processed = false;
        let lastError: unknown;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
          try {
            await options.onMessage(validation.data, message.topic);
            processed = true;
            break;
          } catch (error) {
            lastError = error;
            options.logger.warn(
              { err: error, topic: message.topic, attempt, maxRetries },
              'Error processing Kafka message',
            );
            if (attempt < maxRetries) {
              await sleep(computeBackoffMs({ attempt, baseDelayMs: 500, maxDelayMs: 5_000 }));
            }
          }
        }

        if (!processed) {
          const errMessage = lastError instanceof Error ? lastError.message : 'Unknown error';
          options.logger.error(
            { topic: message.topic, error: errMessage },
            'Exhausted retries; routing Kafka message to DLQ',
          );
          await sendToDlq(message.topic, rawValue, errMessage, maxRetries);
        }

        await message.commit();
      }
    },

    stop: async (): Promise<void> => {
      running = false;
      if (stream) {
        await stream.close();
        stream = null;
      }
      await consumer.close(true);
      options.logger.info({ groupId }, 'Kafka consumer stopped');
    },
  };
}
