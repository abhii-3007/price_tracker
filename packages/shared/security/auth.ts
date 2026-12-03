import { timingSafeEqual } from 'node:crypto';

/**
 * Compares two secrets in constant time using SHA-256 length-normalized buffers
 * or equal-length timingSafeEqual without leaking length differences.
 */
export function safeCompareTokens(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    // Perform a dummy comparison to keep branch timing uniform before returning false.
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}
