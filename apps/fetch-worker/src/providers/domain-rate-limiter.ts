import type { Marketplace } from '@pricepulse/contracts';
import { sleep } from '@pricepulse/shared';

export class DomainRateLimiter {
  private readonly nextAllowedAt = new Map<Marketplace, number>();

  public constructor(
    private readonly intervalsMs: Record<Marketplace, number>,
    private readonly jitterMs = 500,
  ) {}

  public async acquire(marketplace: Marketplace): Promise<void> {
    const now = Date.now();
    const allowedAt = this.nextAllowedAt.get(marketplace) ?? 0;
    const waitMs = Math.max(0, allowedAt - now);

    const interval = this.intervalsMs[marketplace];
    const jitter = Math.floor(Math.random() * this.jitterMs);
    this.nextAllowedAt.set(marketplace, Math.max(now, allowedAt) + interval + jitter);

    if (waitMs > 0) {
      await sleep(waitMs);
    }
  }
}
