// File: src/app/robots.ts
// Purpose: robots.txt — crawl everything public (including AI crawlers, so LLMs can cite us),
// keep private and parameterised surfaces out.

import type { MetadataRoute } from "next";
import { blockedCrawlers } from "@/lib/content/seo";
import { publicCrawlerPolicy } from "@/lib/server/settings";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const blocked = blockedCrawlers(await publicCrawlerPolicy());
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/v1/", "/llms.txt", "/llms-full.txt", "/openapi.json"],
        disallow: ["/admin", "/studio", "/ops", "/billing", "/support", "/leaving", "/account", "/maker", "/sign-in", "/saved", "/compare?", "/api/mcp", "/api/telegram", "/api/studio", "/api/claims", "/api/cron", "/api/ops", "/api/billing", "/api/support", "/api/webhooks", "/api/me", "/api/community", "/api/ai-stack", "/api/digest"],
      },
      // Set by staff in Studio → Settings. Search and training crawlers are controlled separately.
      ...(blocked.length ? [{ userAgent: blocked, disallow: ["/"] }] : []),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
