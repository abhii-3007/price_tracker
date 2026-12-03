export const MARKETPLACES = ['amazon_in', 'flipkart'] as const;
export type Marketplace = (typeof MARKETPLACES)[number];

export const AVAILABILITIES = ['in_stock', 'out_of_stock', 'unknown'] as const;
export type Availability = (typeof AVAILABILITIES)[number];

export const PRODUCT_STATUSES = [
  'pending',
  'live',
  'blocked',
  'rate_limited',
  'unavailable',
  'error',
] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const SNAPSHOT_STATUSES = [
  'live',
  'blocked',
  'rate_limited',
  'unavailable',
  'error',
] as const;
export type SnapshotStatus = (typeof SNAPSHOT_STATUSES)[number];

export const EXTRACTION_METHODS = ['cheerio', 'playwright', 'none'] as const;
export type ExtractionMethod = (typeof EXTRACTION_METHODS)[number];

export const ALERT_RULE_TYPES = ['below_price', 'percent_drop', 'back_in_stock'] as const;
export type AlertRuleType = (typeof ALERT_RULE_TYPES)[number];

export const NOTIFICATION_CHANNELS = ['telegram', 'email'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const DELIVERY_STATUSES = ['pending', 'sent', 'failed'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const OUTBOX_STATUSES = ['pending', 'published', 'failed'] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

export interface ProductRecord {
  id: string;
  marketplace: Marketplace;
  externalId: string;
  canonicalUrl: string;
  title: string;
  imageUrl: string | null;
  currency: 'INR';
  currentPricePaise: number | null;
  mrpPaise: number | null;
  availability: Availability;
  lastStatus: ProductStatus;
  lastStatusReason: string | null;
  checkIntervalSeconds: number;
  nextCheckAt: Date;
  lastCheckedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PriceSnapshotRecord {
  id: number;
  productId: string;
  pricePaise: number | null;
  mrpPaise: number | null;
  availability: Availability;
  status: SnapshotStatus;
  extractionMethod: ExtractionMethod;
  httpStatus: number | null;
  capturedAt: Date;
}

export interface AlertRecord {
  id: string;
  productId: string;
  ruleType: AlertRuleType;
  targetPricePaise: number | null;
  dropBps: number | null;
  channel: NotificationChannel;
  destination: string;
  cooldownMinutes: number;
  isActive: boolean;
  lastTriggeredAt: Date | null;
  createdAt: Date;
}

export interface OutboxEventRecord {
  id: string;
  topic: string;
  partitionKey: string;
  eventType: string;
  payloadJson: string;
  status: OutboxStatus;
  attemptCount: number;
  lastError: string | null;
  createdAt: Date;
  publishedAt: Date | null;
}

export interface NotificationDeliveryRecord {
  id: string;
  alertId: string;
  eventId: string;
  snapshotId: number;
  channel: NotificationChannel;
  status: DeliveryStatus;
  providerMessageId: string | null;
  errorMessage: string | null;
  attemptCount: number;
  createdAt: Date;
  sentAt: Date | null;
}
