import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __BUILD_VERSION__: JSON.stringify('test') },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.ts', 'research/tools/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
  },
});
