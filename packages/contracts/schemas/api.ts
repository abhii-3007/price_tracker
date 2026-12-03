import { z } from 'zod';
import {
  ALERT_RULE_TYPES,
  AVAILABILITIES,
  EXTRACTION_METHODS,
  MARKETPLACES,
  NOTIFICATION_CHANNELS,
  SNAPSHOT_STATUSES,
} from '../types/domain.js';

export const marketplaceSchema = z.enum(MARKETPLACES);
export const availabilitySchema = z.enum(AVAILABILITIES);
export const snapshotStatusSchema = z.enum(SNAPSHOT_STATUSES);
export const extractionMethodSchema = z.enum(EXTRACTION_METHODS);
export const alertRuleTypeSchema = z.enum(ALERT_RULE_TYPES);
export const notificationChannelSchema = z.enum(NOTIFICATION_CHANNELS);

export const paiseSchema = z.number().int().nonnegative().max(99_999_999_900);

export const uuidParamSchema = z.object({
  id: z.string().uuid(),
});

export const createProductBodySchema = z.object({
  url: z.string().trim().url().max(1024),
  checkIntervalSeconds: z.number().int().min(300).max(86_400).optional(),
});

export const historyQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d', 'all']).default('7d'),
});

export const createAlertBodySchema = z
  .object({
    productId: z.string().uuid(),
    ruleType: alertRuleTypeSchema,
    targetPricePaise: paiseSchema.optional(),
    dropBps: z.number().int().min(100).max(9_900).optional(),
    channel: notificationChannelSchema,
    destination: z.string().trim().min(3).max(320),
    cooldownMinutes: z.number().int().min(5).max(10_080).default(60),
  })
  .superRefine((data, ctx) => {
    if (data.ruleType === 'below_price' && data.targetPricePaise === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetPricePaise'],
        message: 'targetPricePaise is required for below_price rules',
      });
    }
    if (data.ruleType === 'percent_drop' && data.dropBps === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dropBps'],
        message: 'dropBps is required for percent_drop rules',
      });
    }
    if (data.channel === 'email' && !z.string().email().safeParse(data.destination).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destination'],
        message: 'Valid email address is required for email notifications',
      });
    }
    if (data.channel === 'telegram' && !/^-?\d{5,20}$/.test(data.destination)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destination'],
        message: 'Telegram destination must be a numeric chat ID',
      });
    }
  });

export const updateAlertBodySchema = z.object({
  isActive: z.boolean().optional(),
  targetPricePaise: paiseSchema.optional(),
  dropBps: z.number().int().min(100).max(9_900).optional(),
  cooldownMinutes: z.number().int().min(5).max(10_080).optional(),
});

export const alertsQuerySchema = z.object({
  productId: z.string().uuid().optional(),
});

export const deliveriesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const testNotificationBodySchema = z
  .object({
    channel: notificationChannelSchema,
    destination: z.string().trim().min(3).max(320),
  })
  .superRefine((data, ctx) => {
    if (data.channel === 'email' && !z.string().email().safeParse(data.destination).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destination'],
        message: 'Valid email address is required for email notifications',
      });
    }
    if (data.channel === 'telegram' && !/^-?\d{5,20}$/.test(data.destination)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destination'],
        message: 'Telegram destination must be a numeric chat ID',
      });
    }
  });

export const extractedProductSchema = z.object({
  title: z.string().trim().min(1).max(512).nullable(),
  imageUrl: z.string().url().max(512).nullable(),
  pricePaise: paiseSchema.nullable(),
  mrpPaise: paiseSchema.nullable(),
  currency: z.literal('INR'),
  availability: availabilitySchema,
  status: snapshotStatusSchema,
  statusReason: z.string().max(255).nullable(),
  extractionMethod: extractionMethodSchema,
  httpStatus: z.number().int().min(100).max(599).nullable(),
});

export type CreateProductBody = z.infer<typeof createProductBodySchema>;
export type CreateAlertBody = z.infer<typeof createAlertBodySchema>;
export type UpdateAlertBody = z.infer<typeof updateAlertBodySchema>;
export type TestNotificationBody = z.infer<typeof testNotificationBodySchema>;
export type ExtractedProduct = z.infer<typeof extractedProductSchema>;
