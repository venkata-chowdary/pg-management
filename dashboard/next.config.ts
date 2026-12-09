import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    optimizePackageImports: ["lucide-react", "date-fns"],
    staleTimes: { dynamic: 30, static: 180 },
  },
  async redirects() {
    return [{ source: "/", destination: "/overview", permanent: false }];
  },
  async headers() {
    const privateHeaders = [{ key: "Cache-Control", value: "private, no-store" }];
    return [
      { source: "/overview", headers: privateHeaders },
      { source: "/payments/:path*", headers: privateHeaders },
      { source: "/tenants/:path*", headers: privateHeaders },
      { source: "/rent-history", headers: privateHeaders },
      { source: "/settings/:path*", headers: privateHeaders },
    ];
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
