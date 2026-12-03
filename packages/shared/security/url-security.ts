import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { ValidationError } from '../errors/app-error.js';

export type SupportedMarketplace = 'amazon_in' | 'flipkart';

export interface CanonicalProductUrl {
  marketplace: SupportedMarketplace;
  externalId: string;
  canonicalUrl: string;
  hostname: string;
}

const ALLOWED_AMAZON_HOSTS = new Set(['amazon.in', 'www.amazon.in']);
const ALLOWED_FLIPKART_HOSTS = new Set(['flipkart.com', 'www.flipkart.com']);
const AMAZON_ASIN_REGEX = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i;
const FLIPKART_PID_REGEX = /^[A-Z0-9]{8,32}$/i;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];
  if (a === 0) return true; // "this network"
  if (a === 10) return true; // RFC1918
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT RFC6598
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('::ffff:')) {
    const mappedV4 = normalized.slice('::ffff:'.length);
    if (isIP(mappedV4) === 4) {
      return isPrivateIpv4(mappedV4);
    }
  }
  if (normalized.startsWith('fe80:')) return true; // link-local
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local address
  if (normalized.startsWith('ff')) return true; // multicast
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const ipVersion = isIP(ip);
  if (ipVersion === 4) return isPrivateIpv4(ip);
  if (ipVersion === 6) return isPrivateIpv6(ip);
  return true;
}

/**
 * Resolves a hostname and rejects private, loopback, link-local, or reserved IP addresses (SSRF guard).
 */
export async function assertPublicHostname(hostname: string): Promise<void> {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) {
    throw new ValidationError('Hostname must not be empty');
  }

  if (isIP(normalized) !== 0) {
    if (isPrivateOrReservedIp(normalized)) {
      throw new ValidationError('Target IP address is not publicly routable');
    }
    return;
  }

  const records = await lookup(normalized, { all: true });
  if (records.length === 0) {
    throw new ValidationError('Hostname could not be resolved');
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new ValidationError('Hostname resolves to a non-public IP address');
    }
  }
}

/**
 * Validates and canonicalizes an Amazon India or Flipkart product URL.
 * Rejects non-HTTPS schemes, credentials in URLs, non-standard ports, and unsupported domains.
 */
export function canonicalizeMarketplaceUrl(rawUrl: string): CanonicalProductUrl {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ValidationError('Invalid product URL format');
  }

  if (parsed.protocol !== 'https:') {
    throw new ValidationError('Only HTTPS marketplace URLs are permitted');
  }
  if (parsed.username || parsed.password) {
    throw new ValidationError('URLs containing embedded credentials are not permitted');
  }
  if (parsed.port !== '' && parsed.port !== '443') {
    throw new ValidationError('Custom ports are not permitted on marketplace URLs');
  }

  const hostname = parsed.hostname.toLowerCase();

  if (ALLOWED_AMAZON_HOSTS.has(hostname)) {
    const match = AMAZON_ASIN_REGEX.exec(parsed.pathname);
    const asin = match?.[1]?.toUpperCase();
    if (!asin) {
      throw new ValidationError(
        'Amazon India URL must include a valid 10-character ASIN (/dp/<ASIN>)',
      );
    }
    return {
      marketplace: 'amazon_in',
      externalId: asin,
      canonicalUrl: `https://www.amazon.in/dp/${asin}`,
      hostname: 'www.amazon.in',
    };
  }

  if (ALLOWED_FLIPKART_HOSTS.has(hostname)) {
    const pid = parsed.searchParams.get('pid')?.trim();
    const pathSegments = parsed.pathname.split('/').filter(Boolean);
    const itemSegment = pathSegments.find((seg) => seg.startsWith('itm'));
    const externalId = pid && FLIPKART_PID_REGEX.test(pid) ? pid.toUpperCase() : itemSegment;

    if (!externalId || !pathSegments.includes('p')) {
      throw new ValidationError(
        'Flipkart URL must reference a valid product page (/p/itm... or pid=)',
      );
    }

    const slug = pathSegments[0] ?? 'product';
    const canonicalPath = itemSegment ? `/${slug}/p/${itemSegment}` : parsed.pathname;
    const canonicalUrl =
      pid && FLIPKART_PID_REGEX.test(pid)
        ? `https://www.flipkart.com${canonicalPath}?pid=${externalId}`
        : `https://www.flipkart.com${canonicalPath}`;

    return {
      marketplace: 'flipkart',
      externalId,
      canonicalUrl,
      hostname: 'www.flipkart.com',
    };
  }

  throw new ValidationError('Only amazon.in and flipkart.com product URLs are supported');
}
