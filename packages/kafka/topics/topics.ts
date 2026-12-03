export const TOPICS = {
  SCRAPE_REQUESTED: 'pricepulse.scrape.requested',
  PRICE_FETCHED: 'pricepulse.price.fetched',
  PRICE_UPDATED: 'pricepulse.price.updated',
  ALERT_TRIGGERED: 'pricepulse.alert.triggered',
  DLQ: 'pricepulse.dlq',
} as const;

export type TopicName = (typeof TOPICS)[keyof typeof TOPICS];

export interface TopicDefinition {
  topic: TopicName;
  partitions: number;
  replicas: number;
}

export const TOPIC_DEFINITIONS: readonly TopicDefinition[] = [
  { topic: TOPICS.SCRAPE_REQUESTED, partitions: 3, replicas: 1 },
  { topic: TOPICS.PRICE_FETCHED, partitions: 3, replicas: 1 },
  { topic: TOPICS.PRICE_UPDATED, partitions: 3, replicas: 1 },
  { topic: TOPICS.ALERT_TRIGGERED, partitions: 3, replicas: 1 },
  { topic: TOPICS.DLQ, partitions: 1, replicas: 1 },
];
