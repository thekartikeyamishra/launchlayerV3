// The setup script must create plans that our own price check accepts.
import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { paypal, razorpay } from "@/lib/server/billing/providers";

const run = promisify(execFile);
const plans = new Map<string, Record<string, unknown>>();
let server: Server;
let base = "";

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c)).on("end", () => {
      const path = req.url ?? "";
      const send = (o: unknown) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
      if (path.endsWith("/oauth2/token")) return send({ access_token: "t", expires_in: 900 });
      if (path.endsWith("/catalogs/products")) return send({ id: "PROD-1" });
      const id = path.split("/").pop()!;
      if (req.method === "GET") return send(plans.get(id) ?? {});
      const made = { ...(JSON.parse(raw) as Record<string, unknown>), id: `plan_${plans.size + 1}` };
      plans.set(made.id, made);
      return send(made);
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });

const keys = { RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "w", PAYPAL_CLIENT_ID: "c", PAYPAL_CLIENT_SECRET: "s", PAYPAL_WEBHOOK_ID: "w" };

describe("billing setup script", () => {
  it("creates plans whose prices match the price book", async () => {
    const { stdout } = await run("node", ["scripts/setup-billing.mjs"], { env: { ...process.env, ...keys, RAZORPAY_API: base, PAYPAL_API: base } });
    const made = Object.fromEntries([...stdout.matchAll(/^(\w+_PLAN_\w+)=(\S+)$/gm)].map((m) => [m[1]!, m[2]!]));
    expect(Object.keys(made).sort()).toEqual(["PAYPAL_PLAN_MONTHLY", "PAYPAL_PLAN_YEARLY", "RAZORPAY_PLAN_MONTHLY", "RAZORPAY_PLAN_YEARLY"]);
    const f = ((url: string, init: RequestInit) => fetch(base + new URL(url).pathname, init)) as typeof fetch;
    const env = { ...keys, ...made } as unknown as NodeJS.ProcessEnv;
    for (const p of [razorpay(env, f)!, paypal(env, f)!]) for (const sku of ["maker_pro_monthly", "maker_pro_yearly"] as const) expect(await p.planProblem(sku)).toBeNull();
  });
  it("refuses live keys unless told", async () => {
    await expect(run("node", ["scripts/setup-billing.mjs"], { env: { ...process.env, ...keys, RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_API: base } })).rejects.toThrow(/LIVE/);
  });
});
