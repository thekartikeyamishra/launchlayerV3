// File: src/app/api/webhooks/[provider]/route.ts
// Purpose: Payment notifications. The signature is checked against the exact bytes received.
import { handleWebhook } from "@/lib/server/billing/service";
import { providers } from "@/lib/server/billing/providers";
import { json } from "@/lib/server/api";
import { getStore, storeReady } from "@/lib/server/store";
import { clientIp, rateLimited } from "@/lib/public-api";

export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (provider !== "razorpay" && provider !== "paypal") return json({ error: "Not found" }, 404);
  if (rateLimited(`hook:${clientIp(req)}`, 300)) return json({ error: "Too many requests" }, 429);
  if (Number(req.headers.get("content-length") ?? 0) > 500_000) return json({ error: "Too large" }, 413);
  if (!storeReady()) return json({ error: "Not configured" }, 503);
  const store = await getStore();
  try {
    const r = await handleWebhook(store, providers(store), provider, await req.text(), req.headers);
    return json({ result: r.result }, r.status);
  } catch {
    return json({ result: "failed" }, 500);
  }
}
