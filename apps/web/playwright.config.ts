import { defineConfig } from '@playwright/test';
// Uji layar memakai MODE DEMO (data REKAAN di memori, tanpa Supabase).
export default defineConfig({
  testDir: './uji',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: process.env.KAS_BASE || 'http://localhost:3100', viewport: { width: 1440, height: 900 } },
  webServer: process.env.KAS_BASE ? undefined : {
    command: 'pnpm build && pnpm exec next start -p 3100',
    url: 'http://localhost:3100/masuk',
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: { KAS_MODE: 'demo', KAS_UJI: '1', NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '' },
  },
});
