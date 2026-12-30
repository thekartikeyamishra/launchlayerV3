// File: src/app/badge/[slug]/route.ts
// Purpose: SVG badge makers embed on their sites. It shows real results once five people have answered. Each embed links back
// to the tool page — an organic backlink and referral channel at zero acquisition cost.

import { getAllTools } from "@/lib/directory";
import { answers, ENOUGH, toolOutcomes } from "@/lib/stacks-server";

export const revalidate = 86400;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = (await getAllTools()).find((t) => t.slug === slug.replace(/\.svg$/, ""));
  const dark = new URL(req.url).searchParams.get("theme") === "dark";
  const bg = dark ? "#14213d" : "#ffffff";
  const fg = dark ? "#ffffff" : "#14213d";
  const sub = dark ? "#9fb0c8" : "#5b6b85";
  const border = dark ? "#14213d" : "#e2e7ef";
  // Real answers replace the plain line once there are enough. A maker cannot choose to show or hide them.
  const o = tool ? await toolOutcomes(tool.slug) : null;
  const line = o && answers(o) >= ENOUGH ? `DID THE JOB FOR ${o.yes} OF ${answers(o)}` : "LISTED ON LAUNCHLAYER";
  const label = tool ? esc(tool.name.length > 24 ? `${tool.name.slice(0, 23)}…` : tool.name) : "AI tools directory";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="54" viewBox="0 0 220 54" role="img" aria-label="Listed on LaunchLayer">
<title>Listed on LaunchLayer</title>
<rect x="0.5" y="0.5" width="219" height="53" rx="11" fill="${bg}" stroke="${border}"/>
<rect x="11" y="11" width="32" height="32" rx="8" fill="#ffc247"/>
<g transform="translate(13.2 14) scale(.23)"><path d="M60 24 Q59 17 63 13" stroke="#0a5f4e" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="64" cy="8" r="9.5" fill="#fff6c9"/><circle cx="17" cy="62" r="7" fill="#0a5f4e"/><circle cx="103" cy="62" r="7" fill="#0a5f4e"/><path d="M60 22C92 22 103 34 103 63 103 97 92 110 60 110 28 110 17 97 17 63 17 34 28 22 60 22Z" fill="#0e8a70"/><rect x="25" y="38" width="70" height="52" rx="24" fill="#fff7e6"/><ellipse cx="46" cy="59" rx="7" ry="9" fill="#14213d"/><ellipse cx="74" cy="59" rx="7" ry="9" fill="#14213d"/><path d="M53 72Q60 79 67 72" stroke="#14213d" stroke-width="5" fill="none" stroke-linecap="round"/></g>
<text x="54" y="23" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="10" font-weight="600" letter-spacing=".06em" fill="${sub}">${line}</text>
<text x="54" y="40" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="14" font-weight="700" fill="${fg}">${label}</text>
</svg>`;
  return new Response(svg, {
    status: tool ? 200 : 404,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
