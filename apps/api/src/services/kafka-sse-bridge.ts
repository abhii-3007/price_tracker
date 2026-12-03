import { z } from 'zod';
import { alertTriggeredEventSchema, priceUpdatedEventSchema } from '@pricepulse/contracts';
import {
  createEventProducer,
  createManagedConsumer,
  TOPICS,
  type EventProducer,
  type KafkaConfig,
  type ManagedConsumer,
} from '@pricepulse/kafka';
import type { AppLogger } from '@pricepulse/shared';
import type { SseHub } from './sse-hub.js';

const sseBridgeEventSchema = z.union([priceUpdatedEventSchema, alertTriggeredEventSchema]);

export class KafkaSseBridge {
  private producer: EventProducer | null = null;
  private consumer: ManagedConsumer | null = null;

  public constructor(
    private readonly kafkaConfig: KafkaConfig,
    private readonly sseHub: SseHub,
    private readonly logger: AppLogger,
  ) {}

  public start(): void {
    this.producer = createEventProducer(this.kafkaConfig, this.logger);
    this.consumer = createManagedConsumer({
      kafkaConfig: this.kafkaConfig,
      groupSuffix: 'api-sse',
      topics: [TOPICS.PRICE_UPDATED, TOPICS.ALERT_TRIGGERED],
      schema: sseBridgeEventSchema,
      logger: this.logger,
      dlqProducer: this.producer,
      onMessage: async (event) => {
        this.sseHub.broadcast(event.eventType, event.payload);
      },
    });

    void this.consumer.start().catch((error: unknown) => {
      this.logger.warn(
        { err: error },
        'Kafka SSE bridge consumer stopped or unavailable; live SSE updates paused',
      );
    });
  }

  public async stop(): Promise<void> {
    if (this.consumer) {
      await this.consumer.stop();
      this.consumer = null;
    }
    if (this.producer) {
      await this.producer.close();
      this.producer = null;
    }
  }
}
