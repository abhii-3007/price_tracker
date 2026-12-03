import { describe, expect, it } from 'vitest';
import {
  calculateDropBps,
  formatBpsAsPercent,
  formatInrFromPaise,
  parseEnv,
  rupeesToPaise,
  baseEnvSchema,
  ValidationError,
} from '@pricepulse/shared';
import {
  createAlertBodySchema,
  createEventEnvelope,
  createProductBodySchema,
  priceUpdatedEventSchema,
} from '@pricepulse/contracts';
import { splitSqlStatements } from '@pricepulse/database';
import { shouldTriggerAlert } from '../../apps/notification-worker/src/evaluator.js';

describe('Money and paise utilities', () => {
  it('converts rupee strings and numbers into exact integer paise without float drift', () => {
    expect(rupeesToPaise('1,499.00')).toBe(149900);
    expect(rupeesToPaise('₹49,999.95')).toBe(4999995);
    expect(rupeesToPaise(299.99)).toBe(29999);
    expect(rupeesToPaise('199.9')).toBe(19990);
  });

  it('formats paise into Indian Rupee notation', () => {
    expect(formatInrFromPaise(149900)).toBe('₹1,499.00');
    expect(formatInrFromPaise(10000050)).toBe('₹1,00,000.50');
  });

  it('computes percentage drop in integer basis points', () => {
    expect(calculateDropBps(100000, 87500)).toBe(1250);
    expect(formatBpsAsPercent(1250)).toBe('12.50%');
    expect(calculateDropBps(100000, 100000)).toBe(0);
  });
});

describe('Environment and contract Zod validation', () => {
  it('validates base env defaults and rejects invalid log levels', () => {
    const valid = parseEnv(baseEnvSchema, { NODE_ENV: 'test', LOG_LEVEL: 'warn' });
    expect(valid.NODE_ENV).toBe('test');
    expect(valid.LOG_LEVEL).toBe('warn');
    expect(valid.LOG_PRETTY).toBe(false);

    expect(() => parseEnv(baseEnvSchema, { LOG_LEVEL: 'verbose' })).toThrow(ValidationError);
  });

  it('validates alert rule invariants for below_price and channels', () => {
    expect(
      createAlertBodySchema.safeParse({
        productId: '550e8400-e29b-41d4-a716-446655440000',
        ruleType: 'below_price',
        channel: 'telegram',
        destination: '123456789',
      }).success,
    ).toBe(false);

    expect(
      createAlertBodySchema.safeParse({
        productId: '550e8400-e29b-41d4-a716-446655440000',
        ruleType: 'below_price',
        targetPricePaise: 149900,
        channel: 'telegram',
        destination: '123456789',
      }).success,
    ).toBe(true);

    expect(
      createProductBodySchema.safeParse({ url: 'https://www.amazon.in/dp/B0EXAMPLE1' }).success,
    ).toBe(true);
  });

  it('creates and validates Kafka event envelopes', () => {
    const envelope = createEventEnvelope('price.updated', {
      productId: '550e8400-e29b-41d4-a716-446655440000',
      snapshotId: 12,
      marketplace: 'amazon_in' as const,
      title: 'Test Product',
      canonicalUrl: 'https://www.amazon.in/dp/B0EXAMPLE1',
      previousPricePaise: 200000,
      currentPricePaise: 175000,
      mrpPaise: 250000,
      previousAvailability: 'in_stock' as const,
      availability: 'in_stock' as const,
      status: 'live' as const,
      statusReason: null,
      capturedAt: new Date().toISOString(),
    });

    expect(priceUpdatedEventSchema.safeParse(envelope).success).toBe(true);
  });
});

describe('SQL migration statement splitter and alert evaluator', () => {
  it('splits multi-statement SQL files cleanly', () => {
    const statements = splitSqlStatements('CREATE TABLE a (id INT);\nCREATE TABLE b (id INT);\n');
    expect(statements).toHaveLength(2);
  });

  it('evaluates below_price, percent_drop, and cooldown windows accurately', () => {
    const now = new Date('2026-12-03T10:00:00.000Z');
    const baseEvent = {
      productId: '550e8400-e29b-41d4-a716-446655440000',
      snapshotId: 1,
      marketplace: 'amazon_in' as const,
      title: 'Item',
      canonicalUrl: 'https://www.amazon.in/dp/B0EXAMPLE1',
      previousPricePaise: 200000,
      currentPricePaise: 150000,
      mrpPaise: 250000,
      previousAvailability: 'in_stock' as const,
      availability: 'in_stock' as const,
      status: 'live' as const,
      statusReason: null,
      capturedAt: now.toISOString(),
    };

    const alert = {
      id: '550e8400-e29b-41d4-a716-446655440001',
      productId: baseEvent.productId,
      ruleType: 'percent_drop' as const,
      targetPricePaise: null,
      dropBps: 2000, // 20%
      channel: 'email' as const,
      destination: 'ops@example.com',
      cooldownMinutes: 60,
      isActive: true,
      lastTriggeredAt: null,
      createdAt: now,
    };

    expect(shouldTriggerAlert(alert, baseEvent, now)).toBe(true);
    expect(
      shouldTriggerAlert(
        { ...alert, lastTriggeredAt: new Date('2026-12-03T09:30:00.000Z') },
        baseEvent,
        now,
      ),
    ).toBe(false);
    expect(shouldTriggerAlert(alert, { ...baseEvent, status: 'blocked' }, now)).toBe(false);
  });
});
