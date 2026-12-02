import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { globalSetup: ['./siapkan.ts'], fileParallelism: false, testTimeout: 20000, hookTimeout: 60000 },
});
