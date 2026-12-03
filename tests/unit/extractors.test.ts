import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseAmazonProductHtml,
  parseFlipkartProductHtml,
} from '../../apps/fetch-worker/src/extractors/marketplace-extractor.js';

const fixturesDir = resolve(process.cwd(), 'tests/fixtures');

describe('Marketplace Cheerio HTML extractors (static test fixtures)', () => {
  it('parses Amazon India static fixture into exact integer paise', () => {
    const html = readFileSync(resolve(fixturesDir, 'amazon-sample.html'), 'utf8');
    const result = parseAmazonProductHtml(html, 200);

    expect(result.status).toBe('live');
    expect(result.title).toBe('Test Fixture Headphones Pro');
    expect(result.pricePaise).toBe(249900);
    expect(result.mrpPaise).toBe(399900);
    expect(result.availability).toBe('in_stock');
    expect(result.currency).toBe('INR');
  });

  it('parses Flipkart static fixture into exact integer paise', () => {
    const html = readFileSync(resolve(fixturesDir, 'flipkart-sample.html'), 'utf8');
    const result = parseFlipkartProductHtml(html, 200);

    expect(result.status).toBe('live');
    expect(result.title).toBe('Test Fixture Mechanical Keyboard');
    expect(result.pricePaise).toBe(419900);
    expect(result.mrpPaise).toBe(549900);
    expect(result.availability).toBe('in_stock');
  });

  it('halts immediately and marks blocked on CAPTCHA fixture without fabricating price', () => {
    const html = readFileSync(resolve(fixturesDir, 'captcha-sample.html'), 'utf8');
    const result = parseAmazonProductHtml(html, 200);

    expect(result.status).toBe('blocked');
    expect(result.pricePaise).toBeNull();
    expect(result.statusReason).toContain('Anti-bot or CAPTCHA');
  });
});
