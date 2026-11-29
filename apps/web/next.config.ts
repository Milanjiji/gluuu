import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  logging: {
    incomingRequests: {
      ignore: [/^\/api\/whatsapp\//],
    },
  },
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
