import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  // Node-only proof verification (attestor-core, DKIM); load from node_modules at runtime.
  serverExternalPackages: ['@reclaimprotocol/client'],
  // The /try PDF letter reads its fonts from disk at request time.
  outputFileTracingIncludes: {
    '/api/try/verifications/[id]/report': ['./app/lib/try/fonts/**'],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  async redirects() {
    return [
      {
        source: '/identity',
        destination: '/age-and-identity',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
