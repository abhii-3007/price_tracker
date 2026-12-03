export interface BackoffOptions {
  attempt: number;
  baseDelayMs?: number | undefined;
  maxDelayMs?: number | undefined;
  jitterRatio?: number | undefined;
}

/**
 * Computes exponential backoff with bounded random jitter.
 */
export function computeBackoffMs(options: BackoffOptions): number {
  const base = options.baseDelayMs ?? 1_000;
  const maxDelay = options.maxDelayMs ?? 60_000;
  const jitterRatio = options.jitterRatio ?? 0.2;
  const exponential = Math.min(maxDelay, base * 2 ** Math.max(0, options.attempt - 1));
  const jitterSpan = exponential * jitterRatio;
  const offset = (Math.random() * 2 - 1) * jitterSpan;
  return Math.max(0, Math.round(exponential + offset));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
