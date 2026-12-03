import { describe, expect, it } from 'vitest';
import {
  isPathAllowedByRules,
  parseRobotsTxt,
} from '../../apps/fetch-worker/src/compliance/robots-checker.js';
import { shouldTriggerAlert } from '../../apps/notification-worker/src/evaluator.js';
import {
  formatBpsPercent,
  formatInrFromPaise,
  parseRupeesInputToPaise,
} from '../../apps/web/src/utils/format.js';

describe('robots.txt compliance parser', () => {
  it('enforces specific user-agent rules and longest-match Allow overrides', () => {
    const robots = `
User-agent: *
Disallow: /gp/cart
Allow: /dp/

User-agent: PricePulseBot
Disallow: /private/
Allow: /private/public-deal
`;

    const rules = parseRobotsTxt(robots, 'PricePulseBot/1.0');
    expect(isPathAllowedByRules('/dp/B0EXAMPLE1', rules)).toBe(true);
    expect(isPathAllowedByRules('/private/secret', rules)).toBe(false);
    expect(isPathAllowedByRules('/private/public-deal', rules)).toBe(true);
  });

  it('falls back to wildcard directives when no specific agent matches', () => {
    const robots = `
User-agent: *
Disallow: /checkout/
`;
    const rules = parseRobotsTxt(robots, 'OtherAgent/1.0');
    expect(isPathAllowedByRules('/checkout/pay', rules)).toBe(false);
    expect(isPathAllowedByRules('/dp/B0EXAMPLE1', rules)).toBe(true);
  });
});

describe('Frontend INR formatting and rule evaluator edge cases', () => {
  it('parses user rupee inputs without floating-point errors', () => {
    expect(parseRupeesInputToPaise('1,499.50')).toBe(149950);
    expect(parseRupeesInputToPaise('₹999')).toBe(99900);
    expect(() => parseRupeesInputToPaise('abc')).toThrow();
    expect(formatInrFromPaise(null)).toBe('—');
    expect(formatBpsPercent(1250)).toBe('12.50%');
  });

  it('evaluates below_price and back_in_stock rules accurately', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    const event = {
      productId: '550e8400-e29b-41d4-a716-446655440000',
      snapshotId: 2,
      marketplace: 'flipkart' as const,
      title: 'Keyboard',
      canonicalUrl: 'https://www.flipkart.com/keyboard/p/itm123',
      previousPricePaise: 500000,
      currentPricePaise: 399900,
      mrpPaise: 550000,
      previousAvailability: 'out_of_stock' as const,
      availability: 'in_stock' as const,
      status: 'live' as const,
      statusReason: null,
      capturedAt: now.toISOString(),
    };

    const belowAlert = {
      id: '550e8400-e29b-41d4-a716-446655440010',
      productId: event.productId,
      ruleType: 'below_price' as const,
      targetPricePaise: 400000,
      dropBps: null,
      channel: 'telegram' as const,
      destination: '123456789',
      cooldownMinutes: 60,
      isActive: true,
      lastTriggeredAt: null,
      createdAt: now,
    };

    const restockAlert = {
      ...belowAlert,
      id: '550e8400-e29b-41d4-a716-446655440011',
      ruleType: 'back_in_stock' as const,
      targetPricePaise: null,
    };

    expect(shouldTriggerAlert(belowAlert, event, now)).toBe(true);
    expect(shouldTriggerAlert(restockAlert, event, now)).toBe(true);
    expect(shouldTriggerAlert({ ...belowAlert, isActive: false }, event, now)).toBe(false);
  });
});
