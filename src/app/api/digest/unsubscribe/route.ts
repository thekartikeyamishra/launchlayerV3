// File: src/app/api/digest/unsubscribe/route.ts
// Purpose: One-click unsubscribe (RFC 8058). GET shows a confirmation page; POST is what mail
// apps call from the "Unsubscribe" button. Links are HMAC-signed per person.

import { adminConfigured, adminDb } from "@/lib/admin-server";
import { verifyUnsubscribeToken } from "@/lib/digest-token";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

async function unsubscribe(req: Request): Promise<boolean> {
  const p = new URL(req.url).searchParams;
  const uid = p.get("u") ?? "";
  const token = p.get("t") ?? "";
  try {
    if (!adminConfigured() || !verifyUnsubscribeToken(uid, token)) return false;
    await (await adminDb()).collection("digestSubscribers").doc(uid).set({ active: false }, { merge: true });
    return true;
  } catch {
    return false;
  }
}

const shell = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · LaunchLayer</title></head>
<body style="font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f7f9;color:#14213d;margin:0;padding:48px 16px">
<main style="max-width:480px;margin:auto;background:#fff;border:1px solid #e2e7ef;border-radius:14px;padding:28px"><h1 style="font-size:22px;margin:0 0 8px">${title}</h1>${body}
<p><a href="${SITE_URL}/account#digest" style="color:#0a5f4e;font-weight:600">Email settings</a> · <a href="${SITE_URL}" style="color:#0a5f4e;font-weight:600">LaunchLayer</a></p></main></body></html>`;

const html = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

/** GET never changes anything — email security scanners open links automatically. */
export function GET(req: Request) {
  const qs = new URL(req.url).search;
  return html(shell("Unsubscribe from the weekly digest?", `<p style="color:#5b6b85">You'll stop getting LaunchLayer's weekly email. Your account stays as it is.</p>
<form method="post" action="/api/digest/unsubscribe${qs.replace(/"/g, "")}"><button type="submit" style="background:#0e7c66;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-weight:600;font-size:15px;cursor:pointer">Unsubscribe</button></form>`));
}

/** POST unsubscribes: used by the confirm button and by mail apps' one-click (RFC 8058). */
export async function POST(req: Request) {
  const ok = await unsubscribe(req);
  const fromBrowser = (req.headers.get("accept") ?? "").includes("text/html");
  if (!fromBrowser) return new Response(null, { status: ok ? 200 : 400 });
  return ok
    ? html(shell("You're unsubscribed", `<p style="color:#5b6b85">You won't get the weekly digest any more. You can turn it back on from your account.</p>`))
    : html(shell("This link isn't valid", `<p style="color:#5b6b85">It may have been copied incompletely. Manage email from your account instead.</p>`), 400);
}
