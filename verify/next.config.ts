import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // This app sits inside the shop website's folder but is built on its own.
  turbopack: { root: path.resolve(".") },
  outputFileTracingRoot: path.resolve("."),
  // The label PDF reads its fonts and logo from disk at request time.
  outputFileTracingIncludes: {
    "/api/admin/batches/*/labels": ["./src/fonts/*.ttf", "./public/logo-mark.png"],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    ];
  },
};

export default nextConfig;
