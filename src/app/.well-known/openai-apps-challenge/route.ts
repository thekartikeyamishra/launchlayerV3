// File: src/app/.well-known/openai-apps-challenge/route.ts
// Purpose: Domain verification for the ChatGPT app directory. Put the token shown in the
// OpenAI Platform (Apps → your app → Domain verification) in OPENAI_APPS_CHALLENGE and redeploy.
export const dynamic = "force-dynamic";

export function GET() {
  const token = process.env.OPENAI_APPS_CHALLENGE?.trim();
  if (!token) return new Response("Not configured", { status: 404, headers: { "Content-Type": "text/plain" } });
  return new Response(token, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
