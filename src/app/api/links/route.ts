// File: src/app/api/links/route.ts
// Purpose: Report an unsafe link, or a warning that is wrong. A person reviews both.
import { z } from "zod";
import { cleanText } from "@/lib/content/text";
import { clientIp, rateLimited } from "@/lib/public-api";
import { inspectLink } from "@/lib/safety/links";
import { errorResponse, json, readJson, UserError } from "@/lib/server/api";
import type { LinkComplaint } from "@/lib/server/ops";
import { getStore } from "@/lib/server/store";
import { createHash } from "node:crypto";

export async function POST(req: Request) {
  try {
    if (rateLimited(`link:${clientIp(req)}`, 5)) throw new UserError("Too many reports at once. Wait a minute.", 429);
    const b = await readJson(req, z.object({ url: z.string().max(2000), kind: z.enum(["unsafe", "false_alarm"]), note: z.string().trim().max(500).default("") }), 5_000);
    const r = inspectLink(b.url);
    if (!r) throw new UserError("That is not a web address.");
    const id = createHash("sha256").update(`${b.kind}|${r.host}`).digest("hex").slice(0, 24);
    await (await getStore()).tx<LinkComplaint>("linkReports", id, (c) => (c?.status === "open" ? null : { id, url: b.url.slice(0, 500), host: r.host, kind: b.kind, note: cleanText(b.note), status: "open", at: new Date().toISOString() }));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
