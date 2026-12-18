import type { NextConfig } from "next";
import { siteConfig } from "./config/site";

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
      // The old site served the whitepaper at /whitepaper, and external links still use it.
      {
        source: '/whitepaper',
        destination: siteConfig.whitepaperUrl,
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
