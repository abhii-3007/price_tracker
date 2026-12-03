import { z } from 'zod';

export const productDtoSchema = z.object({
  id: z.string().uuid(),
  marketplace: z.enum(['amazon_in', 'flipkart']),
  externalId: z.string(),
  canonicalUrl: z.string().url(),
  title: z.string(),
  imageUrl: z.string().nullable(),
  currency: z.literal('INR'),
  currentPricePaise: z.number().int().nonnegative().nullable(),
  mrpPaise: z.number().int().nonnegative().nullable(),
  availability: z.enum(['in_stock', 'out_of_stock', 'unknown']),
  lastStatus: z.enum(['pending', 'live', 'blocked', 'rate_limited', 'unavailable', 'error']),
  lastStatusReason: z.string().nullable(),
  checkIntervalSeconds: z.number().int(),
  lastCheckedAt: z.string().nullable(),
});

export const snapshotDtoSchema = z.object({
  id: z.number().int(),
  productId: z.string().uuid(),
  pricePaise: z.number().int().nonnegative().nullable(),
  mrpPaise: z.number().int().nonnegative().nullable(),
  availability: z.enum(['in_stock', 'out_of_stock', 'unknown']),
  status: z.enum(['live', 'blocked', 'rate_limited', 'unavailable', 'error']),
  extractionMethod: z.enum(['cheerio', 'playwright', 'none']),
  httpStatus: z.number().int().nullable(),
  capturedAt: z.string(),
});

export const alertDtoSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  ruleType: z.enum(['below_price', 'percent_drop', 'back_in_stock']),
  targetPricePaise: z.number().int().nonnegative().nullable(),
  dropBps: z.number().int().nullable(),
  channel: z.enum(['telegram', 'email']),
  destination: z.string(),
  cooldownMinutes: z.number().int(),
  isActive: z.boolean(),
  lastTriggeredAt: z.string().nullable(),
  createdAt: z.string(),
});

export const deliveryDtoSchema = z.object({
  id: z.string().uuid(),
  alertId: z.string().uuid(),
  eventId: z.string().uuid(),
  snapshotId: z.number().int(),
  channel: z.enum(['telegram', 'email']),
  status: z.enum(['pending', 'sent', 'failed']),
  providerMessageId: z.string().nullable(),
  errorMessage: z.string().nullable(),
  attemptCount: z.number().int(),
  createdAt: z.string(),
  sentAt: z.string().nullable(),
  productId: z.string().uuid(),
  productTitle: z.string(),
  destination: z.string(),
});

export type ProductDto = z.infer<typeof productDtoSchema>;
export type SnapshotDto = z.infer<typeof snapshotDtoSchema>;
export type AlertDto = z.infer<typeof alertDtoSchema>;
export type DeliveryDto = z.infer<typeof deliveryDtoSchema>;
export type HistoryRange = '24h' | '7d' | '30d' | 'all';

const TOKEN_STORAGE_KEY = 'pricepulse_admin_token';

export function getOperatorToken(): string {
  if (typeof window === 'undefined') return '';
  return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ?? '';
}

export function setOperatorToken(token: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = token.trim();
  if (trimmed) {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, trimmed);
  } else {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getApiBaseUrl(): string {
  return typeof import.meta.env['VITE_API_BASE_URL'] === 'string' &&
    import.meta.env['VITE_API_BASE_URL'].trim().length > 0
    ? import.meta.env['VITE_API_BASE_URL'].trim().replace(/\/$/, '')
    : 'http://localhost:4000';
}

function buildHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['content-type'] = 'application/json';
  }
  const token = getOperatorToken();
  if (token) {
    headers['authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  return body?.error?.message ?? `${fallback} (HTTP ${String(response.status)})`;
}

export async function fetchProducts(): Promise<ProductDto[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/products`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load products'));
  }
  const json = (await response.json()) as { data: unknown };
  return z.array(productDtoSchema).parse(json.data);
}

export async function createProduct(url: string): Promise<ProductDto> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/products`, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify({ url }),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to track product'));
  }
  const json = (await response.json()) as { data: unknown };
  return productDtoSchema.parse(json.data);
}

export async function refreshProduct(id: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/products/${id}/refresh`, {
    method: 'POST',
    headers: buildHeaders(false),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to queue refresh'));
  }
}

export async function deleteProduct(id: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/products/${id}`, {
    method: 'DELETE',
    headers: buildHeaders(false),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to delete product'));
  }
}

export async function fetchProductHistory(
  id: string,
  range: HistoryRange,
): Promise<{ product: ProductDto; snapshots: SnapshotDto[] }> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/v1/products/${id}/history?range=${encodeURIComponent(range)}`,
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load price history'));
  }
  const json = (await response.json()) as { data: unknown };
  return z
    .object({
      product: productDtoSchema,
      snapshots: z.array(snapshotDtoSchema),
    })
    .parse(json.data);
}

export async function fetchAlerts(productId?: string): Promise<AlertDto[]> {
  const query = productId ? `?productId=${encodeURIComponent(productId)}` : '';
  const response = await fetch(`${getApiBaseUrl()}/api/v1/alerts${query}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load alerts'));
  }
  const json = (await response.json()) as { data: unknown };
  return z.array(alertDtoSchema).parse(json.data);
}

export async function createAlert(input: {
  productId: string;
  ruleType: AlertDto['ruleType'];
  targetPricePaise?: number;
  dropBps?: number;
  channel: AlertDto['channel'];
  destination: string;
  cooldownMinutes: number;
}): Promise<AlertDto> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/alerts`, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to create alert'));
  }
  const json = (await response.json()) as { data: unknown };
  return alertDtoSchema.parse(json.data);
}

export async function toggleAlertActive(id: string, isActive: boolean): Promise<AlertDto> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/alerts/${id}`, {
    method: 'PATCH',
    headers: buildHeaders(true),
    body: JSON.stringify({ isActive }),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to update alert'));
  }
  const json = (await response.json()) as { data: unknown };
  return alertDtoSchema.parse(json.data);
}

export async function deleteAlert(id: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/alerts/${id}`, {
    method: 'DELETE',
    headers: buildHeaders(false),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to delete alert'));
  }
}

export async function fetchDeliveries(limit = 50): Promise<DeliveryDto[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/deliveries?limit=${String(limit)}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load delivery audit log'));
  }
  const json = (await response.json()) as { data: unknown };
  return z.array(deliveryDtoSchema).parse(json.data);
}

export async function sendTestNotification(input: {
  channel: 'telegram' | 'email';
  destination: string;
}): Promise<{ channel: string; providerMessageId: string | null; sentAt: string }> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/notifications/test`, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Test notification failed'));
  }
  const json = (await response.json()) as {
    data: { channel: string; providerMessageId: string | null; sentAt: string };
  };
  return json.data;
}
