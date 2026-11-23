import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts so tests don't load the PWA and CSS plugins.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
  },
});
