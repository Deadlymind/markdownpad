import type { NextConfig } from "next";

/**
 * The whole app runs in the browser, so `next build` writes plain files to `out/` that any
 * static host can serve.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
