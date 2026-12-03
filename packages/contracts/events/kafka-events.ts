import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  availabilitySchema,
  extractionMethodSchema,
  marketplaceSchema,
  notificationChannelSchema,
  paiseSchema,
  snapshotStatusSchema,
} from '../schemas/api.js';

export function createEventEnvelopeSchema<TPayload extends z.ZodTypeAny>(payloadSchema: TPayload) {
  return z.object({
    eventId: z.string().uuid(),
    eventType: z.string().min(1),
    version: z.literal(1),
    occurredAt: z.string().datetime(),
    correlationId: z.string().min(1),
    payload: payloadSchema,
  });
}

export type EventEnvelope<TPayload> = {
  eventId: string;
  eventType: string;
  version: 1;
  occurredAt: string;
  correlationId: string;
  payload: TPayload;
};

export function createEventEnvelope<TPayload>(
  eventType: string,
  payload: TPayload,
  correlationId: string = randomUUID(),
): EventEnvelope<TPayload> {
  return {
    eventId: randomUUID(),
    eventType,
    version: 1,
    occurredAt: new Date().toISOString(),
    correlationId,
    payload,
  };
}

export const priceCheckRequestedPayloadSchema = z.object({
  productId: z.string().uuid(),
  marketplace: marketplaceSchema,
  externalId: z.string().min(1).max(64),
  canonicalUrl: z.string().url(),
  reason: z.enum(['initial_track', 'manual_refresh', 'scheduled_poll']),
});

export const priceFetchedPayloadSchema = z.object({
  productId: z.string().uuid(),
  marketplace: marketplaceSchema,
  canonicalUrl: z.string().url(),
  title: z.string().max(512).nullable(),
  imageUrl: z.string().url().max(512).nullable(),
  pricePaise: paiseSchema.nullable(),
  mrpPaise: paiseSchema.nullable(),
  currency: z.literal('INR'),
  availability: availabilitySchema,
  status: snapshotStatusSchema,
  statusReason: z.string().max(255).nullable(),
  extractionMethod: extractionMethodSchema,
  httpStatus: z.number().int().min(100).max(599).nullable(),
  capturedAt: z.string().datetime(),
});

export const priceUpdatedPayloadSchema = z.object({
  productId: z.string().uuid(),
  snapshotId: z.number().int().positive(),
  marketplace: marketplaceSchema,
  title: z.string().max(512),
  canonicalUrl: z.string().url(),
  previousPricePaise: paiseSchema.nullable(),
  currentPricePaise: paiseSchema.nullable(),
  mrpPaise: paiseSchema.nullable(),
  previousAvailability: availabilitySchema,
  availability: availabilitySchema,
  status: snapshotStatusSchema,
  statusReason: z.string().max(255).nullable(),
  capturedAt: z.string().datetime(),
});

export const alertTriggeredPayloadSchema = z.object({
  alertId: z.string().uuid(),
  productId: z.string().uuid(),
  snapshotId: z.number().int().positive(),
  channel: notificationChannelSchema,
  title: z.string(),
  canonicalUrl: z.string().url(),
  currentPricePaise: paiseSchema.nullable(),
  capturedAt: z.string().datetime(),
});

export const deadLetterPayloadSchema = z.object({
  originalTopic: z.string().min(1),
  consumerGroup: z.string().min(1),
  rawPayload: z.string(),
  errorMessage: z.string(),
  attempts: z.number().int().nonnegative(),
  failedAt: z.string().datetime(),
});

export const priceCheckRequestedEventSchema = createEventEnvelopeSchema(
  priceCheckRequestedPayloadSchema,
);
export const priceFetchedEventSchema = createEventEnvelopeSchema(priceFetchedPayloadSchema);
export const priceUpdatedEventSchema = createEventEnvelopeSchema(priceUpdatedPayloadSchema);
export const alertTriggeredEventSchema = createEventEnvelopeSchema(alertTriggeredPayloadSchema);
export const deadLetterEventSchema = createEventEnvelopeSchema(deadLetterPayloadSchema);

export type PriceCheckRequestedPayload = z.infer<typeof priceCheckRequestedPayloadSchema>;
export type PriceFetchedPayload = z.infer<typeof priceFetchedPayloadSchema>;
export type PriceUpdatedPayload = z.infer<typeof priceUpdatedPayloadSchema>;
export type AlertTriggeredPayload = z.infer<typeof alertTriggeredPayloadSchema>;
export type DeadLetterPayload = z.infer<typeof deadLetterPayloadSchema>;
