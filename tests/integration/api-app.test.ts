import { describe, expect, it } from 'vitest';
import { createLogger } from '@pricepulse/shared';
import { createApp } from '../../apps/api/src/app.js';
import { loadApiConfig } from '../../apps/api/src/config/env.js';
import { SseHub } from '../../apps/api/src/services/sse-hub.js';
import { injectRequest } from '../helpers/http-inject.js';

describe('Express 5 API integration checks', () => {
  const config = loadApiConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    MYSQL_PASSWORD: 'test-only-password',
    ADMIN_API_TOKEN: 'integration-test-token',
  });
  const logger = createLogger({ service: 'api-test', level: 'silent', nodeEnv: 'test' });
  const sseHub = new SseHub(logger);
  const app = createApp({ config, logger, pool: null, sseHub });

  it('serves /api/v1/health/live with correlation header and security headers', async () => {
    const res = await injectRequest(app, {
      method: 'GET',
      url: '/api/v1/health/live',
    });

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
    const body = res.json<{ status: string; service: string }>();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('api');
  });

  it('returns 503 on /api/v1/health/ready when database pool is uninitialized', async () => {
    const res = await injectRequest(app, {
      method: 'GET',
      url: '/api/v1/health/ready',
    });

    expect(res.status).toBe(503);
    const body = res.json<{ status: string }>();
    expect(body.status).toBe('unavailable');
  });

  it('returns structured 404 JSON error on unknown routes without leaking stack traces', async () => {
    const res = await injectRequest(app, {
      method: 'GET',
      url: '/api/v1/nonexistent',
    });

    expect(res.status).toBe(404);
    const body = res.json<{ error: { code: string; message: string } }>();
    expect(body.error.code).toBe('NOT_FOUND');
    expect(res.bodyText).not.toContain('stack');
  });

  it('enforces Bearer auth and Zod validation on POST /api/v1/notifications/test', async () => {
    const unauth = await injectRequest(app, {
      method: 'POST',
      url: '/api/v1/notifications/test',
      body: { channel: 'telegram', destination: '123456789' },
    });
    expect(unauth.status).toBe(401);

    const invalidPayload = await injectRequest(app, {
      method: 'POST',
      url: '/api/v1/notifications/test',
      headers: { authorization: 'Bearer integration-test-token' },
      body: { channel: 'telegram', destination: 'not-numeric-chat-id' },
    });
    expect(invalidPayload.status).toBe(400);

    const unconfigured = await injectRequest(app, {
      method: 'POST',
      url: '/api/v1/notifications/test',
      headers: { authorization: 'Bearer integration-test-token' },
      body: { channel: 'telegram', destination: '123456789' },
    });
    expect(unconfigured.status).toBe(400);
    const body = unconfigured.json<{ error: { message: string } }>();
    expect(body.error.message).toContain('TELEGRAM_BOT_TOKEN');
  });
});
