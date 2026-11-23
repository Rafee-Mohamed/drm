import { defineConfig } from 'vitest/config';
import { resolve } from './vitest.shared.js';
export default defineConfig({
  resolve,
  test: {
    pool: 'threads',
    maxWorkers: 2,
    include: ['test/**/*.test.ts'],
    exclude: ['test/**/*.integration.test.ts'],
  },
});
