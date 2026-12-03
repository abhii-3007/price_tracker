import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    conditions: ['development', 'import', 'default'],
    alias: {
      '@pricepulse/shared': resolve(import.meta.dirname, 'packages/shared/index.ts'),
      '@pricepulse/contracts': resolve(import.meta.dirname, 'packages/contracts/index.ts'),
      '@pricepulse/database': resolve(import.meta.dirname, 'packages/database/index.ts'),
      '@pricepulse/kafka': resolve(import.meta.dirname, 'packages/kafka/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
