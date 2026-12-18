import type { NextConfig } from "next";
import { siteConfig } from "./config/site";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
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
