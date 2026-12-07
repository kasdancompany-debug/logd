import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every LOGD screen is per-user and live, so we use the classic dynamic rendering model.
  cacheComponents: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ];
    return [
      { source: "/:path*", headers: security },
      // Kitchen-tablet, QR and reset links carry secret tokens in the URL: never leak them in a Referer.
      { source: "/k/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/s/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/reset/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/i/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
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
