import { describe, expect, it } from 'vitest';
import { createLogger } from '@pricepulse/shared';
import { createApp } from '../../apps/api/src/app.js';
import { loadApiConfig } from '../../apps/api/src/config/env.js';
import { injectRequest } from '../helpers/http-inject.js';

describe('PricePulse API lifecycle smoke E2E', () => {
  const config = loadApiConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    MYSQL_PASSWORD: 'test-only-password',
  });
  const logger = createLogger({ service: 'api-e2e', level: 'silent', nodeEnv: 'test' });
  const app = createApp({ config, logger, pool: null });

  it('handles liveness probe and propagates client x-request-id end-to-end', async () => {
    const correlationId = 'e2e-req-001';
    const response = await injectRequest(app, {
      method: 'GET',
      url: '/api/v1/health/live',
      headers: { 'x-request-id': correlationId },
    });

    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBe(correlationId);
  });
});
