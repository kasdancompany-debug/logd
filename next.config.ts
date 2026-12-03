import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every LOGD screen is per-user and live, so we use the classic dynamic rendering model.
  cacheComponents: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: {
    serverActions: { bodySizeLimit: "4mb" }, // optional photo evidence (resized client-side)
  },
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
