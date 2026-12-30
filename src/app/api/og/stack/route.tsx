// File: src/app/api/og/stack/route.tsx
// Purpose: The preview picture for a shared stack.
import { ImageResponse } from "next/og";
import { sharedTools } from "@/lib/shared-stack";
import { SITE_URL } from "@/lib/site";

const TINT = ["#0b6f5b", "#0b6c8c", "#5a3fc0", "#b0355a", "#a35200", "#14213d"];
export async function GET(req: Request) {
  const tools = await sharedTools(new URL(req.url).searchParams.get("t"));
  const shown = tools.slice(0, 8);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, background: "linear-gradient(160deg,#ffdc73,#ffb021)", color: "#14213d" }}>
      <div style={{ display: "flex", fontSize: 68, fontWeight: 800, letterSpacing: -2 }}>My AI stack</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 18 }}>{shown.map((t, i) => <div key={t.slug} style={{ display: "flex", alignItems: "center", gap: 16, background: "#fff7e6", borderRadius: 22, padding: "16px 26px 16px 16px", fontSize: 34, fontWeight: 600 }}><div style={{ width: 54, height: 54, borderRadius: 15, background: TINT[i % TINT.length], color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30 }}>{t.name[0]}</div>{t.name}</div>)}{tools.length > 8 && <div style={{ display: "flex", alignItems: "center", fontSize: 34 }}>and {tools.length - 8} more</div>}</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 32 }}><div style={{ display: "flex" }}>Do yours overlap? Check free.</div><div style={{ display: "flex", fontWeight: 700 }}>{new URL(SITE_URL).host.replace("www.", "")}</div></div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
  );
}
