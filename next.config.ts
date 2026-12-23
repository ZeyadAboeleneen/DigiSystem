import type { NextConfig } from "next";

// Internal app: never indexed, never framed, no referrer leakage. HSTS is set by nginx.
const securityHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Not "no-referrer": that sends "Origin: null", and a form pressed before the page finishes loading is refused.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Trying the dev server from a phone on the same Wi-Fi: DEV_ORIGINS holds this machine's address there.
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(",").map((o) => o.trim()).filter(Boolean),
  // Signed contracts are uploaded through a server action (a phone photo or a scanned PDF).
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  // The PDF renderer reads the brand fonts from disk at run time; keep them in the standalone build.
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/@fontsource/cairo/files/*-normal.woff2",
      "./node_modules/@fontsource/poppins/files/poppins-latin-*-normal.woff2",
      // playwright-core reads files (browsers.json, …) the tracer can't see; without them every PDF fails.
      "./node_modules/playwright-core/**/*",
    ],
  },
  // Private files that may sit in the project folder must never be copied into a build.
  outputFileTracingExcludes: { "/*": ["./*.xlsx", "./data/**/*", "./storage/**/*", "./backups/**/*"] },
  serverExternalPackages: ["playwright-core", "web-push"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // A client's address holds their private token: it must not travel to any other page.
      { source: "/c/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
