import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    testTimeout: 15000,
    maxWorkers: 4,
    setupFiles: ['./tests/setup.ts'],
    css: {
      include: [/\?raw$/],
    },
  },
});
