import type { NextConfig } from 'next';

const backendInternalUrl = (
  process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:4000'
).replace(/\/$/, '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['*.trycloudflare.com', '*.ngrok-free.app', '*.loca.lt'],
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000,
    pagesBufferLength: 24,
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendInternalUrl}/api/v1/:path*`,
      },
      {
        source: '/api/docs',
        destination: `${backendInternalUrl}/api/docs`,
      },
      {
        source: '/api/docs/:path*',
        destination: `${backendInternalUrl}/api/docs/:path*`,
      },
    ];
  },
};

export default nextConfig;
