import { assertPublicHostname, canonicalizeMarketplaceUrl } from '@pricepulse/shared';

export async function validateOutboundTarget(rawUrl: string): Promise<{
  canonicalUrl: string;
  hostname: string;
}> {
  const canonical = canonicalizeMarketplaceUrl(rawUrl);
  await assertPublicHostname(canonical.hostname);
  return {
    canonicalUrl: canonical.canonicalUrl,
    hostname: canonical.hostname,
  };
}
