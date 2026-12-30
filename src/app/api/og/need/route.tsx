// File: src/app/api/og/need/route.tsx
// Purpose: The preview picture for a shared request: its words, and one lit lamp per real person.
import { ImageResponse } from "next/og";
import { TELL_AT } from "@/lib/gaps";
import { readThread } from "@/lib/server/demand-read";
import { SITE_URL } from "@/lib/site";

export async function GET(req: Request) {
  const t = await readThread(new URL(req.url).searchParams.get("id") ?? "").catch(() => null);
  if (!t) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const n = t.post.voteCount;
  const title = t.post.title.length > 90 ? `${t.post.title.slice(0, 88)}…` : t.post.title;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, background: "#14213d", color: "white" }}>
      <div style={{ display: "flex", fontSize: 34, color: "#ffc247", fontWeight: 700 }}>{t.closedBy ? `Found: ${t.closedBy.name}` : "Do you need this too?"}</div>
      <div style={{ display: "flex", fontSize: title.length > 50 ? 62 : 78, fontWeight: 800, letterSpacing: -2, lineHeight: 1.08 }}>{title}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        {Array.from({ length: TELL_AT }, (_, i) => <div key={i} style={{ width: 54, height: 54, borderRadius: 27, background: i < n ? "#ffc247" : "#2b3a5e", boxShadow: i < n ? "0 0 34px #ffc247" : "none" }} />)}
        <div style={{ display: "flex", marginLeft: 18, fontSize: 32 }}>{n === 0 ? "Be the first" : `${n} ${n === 1 ? "person needs" : "people need"} it`}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", fontSize: 30, fontWeight: 700 }}>{new URL(SITE_URL).host.replace("www.", "")}</div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" } },
  );
}
