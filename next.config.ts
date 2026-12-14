import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // The app renders no `next/image`. Turning the optimizer off removes the
    // `/_next/image` endpoint, the surface behind several Next.js RCE
    // advisories (GHSA-2464-fhr4-w9xw, GHSA-2xp9-vwfh-vxw4).
    unoptimized: true,
  },
};

export default nextConfig;
