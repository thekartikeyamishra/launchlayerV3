// File: src/app/api/studio/settings/route.ts
// Purpose: Connections, score weights, crawler policy, AI usage and the audit log.
import { revalidatePath } from "next/cache";
import { adapters } from "@/lib/server/ai/provider";
import { limits, type UsageDay } from "@/lib/server/ai/budget";
import { json, readJson, route } from "@/lib/server/api";
import { audit, type AuditEntry } from "@/lib/server/audit";
import { CONNECTORS } from "@/lib/server/connectors";
import { readSettings, settingsSchema } from "@/lib/server/settings";

export const GET = route("platform", async ({ store }) => {
  const [settings, usage, log] = await Promise.all([
    readSettings(store),
    store.list<UsageDay>("aiUsage", { orderBy: "date", limit: 14 }),
    store.list<AuditEntry>("auditLogs", { orderBy: "at", limit: 100 }),
  ]);
  // Names and yes/no states only. Keys and values never leave the server.
  return json({
    settings, log, limits: limits(),
    usage: usage.map(({ byUser: _u, ...d }) => d),
    providers: adapters(process.env).map((a) => ({ id: a.id, small: a.model("small"), large: a.model("large") })),
    connectors: CONNECTORS.map(({ status, ...c }) => ({ ...c, status: status(process.env, true) })),
  });
});

export const PUT = route("platform", async ({ req, store, actor }) => {
  const s = await readJson(req, settingsSchema);
  await store.set("appSettings", "studio", s);
  await audit(store, actor, "settings.changed", "studio", JSON.stringify(s));
  revalidatePath("/robots.txt");
  return json({ settings: s });
});
