import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// `next dev` only serves its scripts to localhost. This adds the machine's own addresses, so a phone on the same Wi-Fi works.
const ownAddresses = Object.values(networkInterfaces()).flatMap((list) =>
  (list ?? []).filter((it) => it.family === "IPv4" && !it.internal).map((it) => it.address),
);

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  allowedDevOrigins: ownAddresses,
  poweredByHeader: false,
  images: {
    // Brush strokes suffer from less.
    qualities: [82],
  },
  cacheComponents: true,
  partialPrefetching: true,
  // At phone width there is a control in every corner, and the badge would sit on one. Errors still show.
  devIndicators: false,
  // Private snaps live outside public/, so serverless builds have to be told to ship them.
  outputFileTracingIncludes: {
    "/api/snap/**": ["./media/private/**/*"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // What someone reads here is nobody else's business.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Lets parental controls recognise the site. https://www.rtalabel.org
          { key: "Rating", value: "RTA-5042-1996-1400-1577-RTA" },
        ],
      },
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
