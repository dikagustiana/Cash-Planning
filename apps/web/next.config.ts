import type { NextConfig } from 'next';
const config: NextConfig = {
  transpilePackages: ['@kas/engine', '@kas/data'],
  poweredByHeader: false,
  typedRoutes: false,
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
};
export default config;
