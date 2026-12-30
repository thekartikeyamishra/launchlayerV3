import type { NextConfig } from "next";

/** Set in apphosting.yaml. Vercel keeps its own copies of pages and needs none of this. */
const onFirebase = process.env.HOST_PLATFORM === "firebase";

/** App Hosting hands the build the public settings of the linked web app, so nobody has to copy them. */
function webAppSettings(): Record<string, string> {
  if (!onFirebase || !process.env.FIREBASE_WEBAPP_CONFIG) return {};
  const c = JSON.parse(process.env.FIREBASE_WEBAPP_CONFIG) as Record<string, string | undefined>;
  const all = { API_KEY: c.apiKey, AUTH_DOMAIN: c.authDomain, PROJECT_ID: c.projectId, STORAGE_BUCKET: c.storageBucket, MESSAGING_SENDER_ID: c.messagingSenderId, APP_ID: c.appId };
  return Object.fromEntries(Object.entries(all).flatMap(([k, v]) => (v && !process.env[`NEXT_PUBLIC_FIREBASE_${k}`] ? [[`NEXT_PUBLIC_FIREBASE_${k}`, v]] : [])));
}

/**
 * Google's network keeps a copy of a page only when it says "public". These pages are the same for
 * everyone and hold nothing personal. Private pages, search and anything signed in are not listed.
 */
const SHARED_PAGES = ["/", "/tools/:slug", "/tasks/:path*", "/categories/:path*", "/compare/:path*", "/articles/:path*", "/demand", "/demand/:id((?!new$)[^/]+)", "/watch/:path*", "/submit", "/lumi", "/help", "/about", "/contact", "/pricing", "/stacks", "/community", "/changes", "/developers", "/editorial-policy", "/legal/:path*"];

const nextConfig: NextConfig = {
  env: webAppSettings(),
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false, // AGENTS.md is written by hand
  compress: true,
  serverExternalPackages: ["firebase-admin", "google-auth-library"],
  images: { formats: ["image/avif", "image/webp"] },
  async redirects() {
    return [
      // The www/apex redirect belongs with the domain settings of the host. Doing it here as well creates an
      // endless loop whenever the two disagree about which host is primary.
      { source: "/llms", destination: "/llms.txt", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), browsing-topics=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ],
      },
      ...(onFirebase ? SHARED_PAGES.map((source) => ({ source, headers: [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" }] })) : []),
      {
        source: "/icons/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }],
      },
      {
        // The film's files carry a number in their name, so a copy can be kept for good.
        source: "/video/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // The service worker must never be cached long-term, or users get stuck on old versions.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
