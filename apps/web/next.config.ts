import type { NextConfig } from 'next';
const config: NextConfig = {
  transpilePackages: ['@kas/engine', '@kas/data'],
  poweredByHeader: false,
  // direktori build terpisah per pekerja (kuli) agar beberapa server dev bisa jalan bersamaan
  distDir: process.env.KAS_DIST || '.next',
  typedRoutes: false,
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
};
export default config;
