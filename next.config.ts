import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// cacheComponents / partialPrefetching are deliberately off: every page in this
// app reads per-participant state, and those features are still experimental
// on OpenNext.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

// Lets `next dev` reach the local D1 database and .dev.vars through getCloudflareContext().
initOpenNextCloudflareForDev();
