import { ValidationError } from '../errors/app-error.js';

const MAX_SAFE_PAISE = 999_999_999_99; // ~₹999.99 Cr integer ceiling

/**
 * Parses a decimal rupee string or number (e.g. "1,499.50" or 1499) into integer paise.
 * Avoids IEEE-754 floating-point drift by splitting integer and fractional digits as strings.
 */
export function rupeesToPaise(input: string | number): number {
  const raw = typeof input === 'number' ? String(input) : input;
  const cleaned = raw.replaceAll(',', '').replaceAll('₹', '').trim();
  const match = /^(\d+)(?:\.(\d{1,2})\d*)?$/.exec(cleaned);
  if (!match) {
    throw new ValidationError(`Invalid INR rupee amount: "${raw}"`);
  }

  const whole = Number.parseInt(match[1] ?? '0', 10);
  const fractionRaw = (match[2] ?? '').padEnd(2, '0');
  const fraction = Number.parseInt(fractionRaw || '0', 10);
  const paise = whole * 100 + fraction;

  if (!Number.isSafeInteger(paise) || paise < 0 || paise > MAX_SAFE_PAISE) {
    throw new ValidationError('Monetary value exceeds safe integer paise range');
  }
  return paise;
}

/**
 * Formats integer paise as an Indian Rupee string (e.g., 149900 -> "₹1,499.00").
 */
export function formatInrFromPaise(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new ValidationError(`Invalid paise integer: ${String(paise)}`);
  }

  const whole = Math.floor(paise / 100);
  const fraction = paise % 100;
  const formattedWhole = new Intl.NumberFormat('en-IN').format(whole);
  return `₹${formattedWhole}.${String(fraction).padStart(2, '0')}`;
}

/**
 * Computes percentage drop in integer basis points (100 bps = 1.00%) using integer arithmetic.
 * Returns 0 if currentPaise >= referencePaise or referencePaise <= 0.
 */
export function calculateDropBps(referencePaise: number, currentPaise: number): number {
  if (
    !Number.isSafeInteger(referencePaise) ||
    !Number.isSafeInteger(currentPaise) ||
    referencePaise <= 0 ||
    currentPaise < 0 ||
    currentPaise >= referencePaise
  ) {
    return 0;
  }

  const diff = referencePaise - currentPaise;
  return Math.floor((diff * 10_000) / referencePaise);
}

/**
 * Formats integer basis points to a percentage string (e.g., 1250 -> "12.50%").
 */
export function formatBpsAsPercent(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return `${String(whole)}.${String(frac).padStart(2, '0')}%`;
}
