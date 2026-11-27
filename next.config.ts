import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  serverExternalPackages: ["@whiskeysockets/baileys", "pino", "jimp", "better-sqlite3"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      {
        source: "/whatsapp-manager",
        destination: "/whatsapp",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
