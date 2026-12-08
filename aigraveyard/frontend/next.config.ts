import type { NextConfig } from "next";

// The browser only ever talks to this Next.js origin. /api/* is proxied to FastAPI,
// so no API URL or secret is exposed in frontend code and CORS is not needed.
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const config: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/api-docs", destination: `${backend}/docs` },          // interactive OpenAPI docs
      { source: "/openapi.json", destination: `${backend}/openapi.json` },
    ];
  },
};

export default config;
