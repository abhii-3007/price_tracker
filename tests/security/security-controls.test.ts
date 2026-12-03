import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import {
  canonicalizeMarketplaceUrl,
  isPrivateOrReservedIp,
  safeCompareTokens,
  ValidationError,
} from '@pricepulse/shared';
import { detectAccessBlock } from '../../apps/fetch-worker/src/security/block-detector.js';

describe('URL allowlist and SSRF protections', () => {
  it('canonicalizes allowed Amazon India and Flipkart HTTPS URLs', () => {
    const amz = canonicalizeMarketplaceUrl(
      'https://www.amazon.in/Some-Product-Title/dp/b0example1?tag=promo&ref=sr_1',
    );
    expect(amz.marketplace).toBe('amazon_in');
    expect(amz.externalId).toBe('B0EXAMPLE1');
    expect(amz.canonicalUrl).toBe('https://www.amazon.in/dp/B0EXAMPLE1');

    const fk = canonicalizeMarketplaceUrl(
      'https://www.flipkart.com/sample-keyboard/p/itm1234567890?pid=KBD12345678&otracker=search',
    );
    expect(fk.marketplace).toBe('flipkart');
    expect(fk.externalId).toBe('KBD12345678');
    expect(fk.canonicalUrl).toBe(
      'https://www.flipkart.com/sample-keyboard/p/itm1234567890?pid=KBD12345678',
    );
  });

  it('rejects non-HTTPS, embedded credentials, custom ports, and untrusted domains', () => {
    expect(() => canonicalizeMarketplaceUrl('http://www.amazon.in/dp/B0EXAMPLE1')).toThrow(
      ValidationError,
    );
    expect(() =>
      canonicalizeMarketplaceUrl('https://user:pass@www.amazon.in/dp/B0EXAMPLE1'),
    ).toThrow(ValidationError);
    expect(() => canonicalizeMarketplaceUrl('https://www.amazon.in:8443/dp/B0EXAMPLE1')).toThrow(
      ValidationError,
    );
    expect(() => canonicalizeMarketplaceUrl('https://evil.example.com/dp/B0EXAMPLE1')).toThrow(
      ValidationError,
    );
  });

  it('flags loopback, link-local, metadata, and RFC1918 IP addresses as non-public', () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.10.2')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);
  });
});

describe('Auth comparison, block detection, and log redaction', () => {
  it('compares bearer tokens in constant time', () => {
    expect(safeCompareTokens('secret-token-123', 'secret-token-123')).toBe(true);
    expect(safeCompareTokens('secret-token-123', 'secret-token-124')).toBe(false);
    expect(safeCompareTokens('short', 'secret-token-123')).toBe(false);
  });

  it('detects HTTP 403, 429, and CAPTCHA challenge responses', () => {
    expect(detectAccessBlock(429, '').status).toBe('rate_limited');
    expect(detectAccessBlock(403, '').status).toBe('blocked');
    expect(detectAccessBlock(200, '<html>cf-turnstile</html>').status).toBe('blocked');
    expect(detectAccessBlock(200, '<html><span>₹999</span></html>').blocked).toBe(false);
  });

  it('redacts sensitive fields in Pino structured logs', () => {
    let output = '';
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        output += chunk.toString();
        callback();
      },
    });
    const logger = pino(
      {
        redact: {
          paths: ['password', 'token', 'telegramBotToken', 'req.headers.authorization'],
          censor: '[REDACTED]',
        },
      },
      stream,
    );

    logger.info(
      {
        password: 'super-secret-password',
        token: 'tok_live_123',
        telegramBotToken: '12345:ABC',
        req: { headers: { authorization: 'Bearer topsecret' } },
      },
      'Test redaction',
    );

    expect(output).not.toContain('super-secret-password');
    expect(output).not.toContain('tok_live_123');
    expect(output).not.toContain('12345:ABC');
    expect(output).not.toContain('Bearer topsecret');
    expect(output).toContain('[REDACTED]');
  });
});
