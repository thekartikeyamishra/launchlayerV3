// File: src/lib/ai-stack.ts
// Purpose: The AI tools someone uses, what they cost, where they overlap, and free tools that do
// the same jobs. Pure functions: every figure comes from prices the person typed.

import { z } from "zod";

export const STACK_CURRENCIES = ["INR", "USD", "EUR", "GBP"] as const;
export type StackCurrency = (typeof STACK_CURRENCIES)[number];
export const FREE_ITEMS = 5;
export const PLUS_ITEMS = 50;

const item = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,90}$/),
  /** What they pay each time, in the smallest unit. 0 = free plan. */
  price: z.number().int().min(0).max(100_000_000),
  every: z.enum(["month", "year"]),
  renews: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), "Use a real date.").nullable(),
});
/** An open format: export it, keep it, or bring it back later. */
export const stackFile = z.object({ format: z.literal("launchlayer.stack"), version: z.literal(1), currency: z.enum(STACK_CURRENCIES), items: z.array(item).max(PLUS_ITEMS) }).refine((f) => new Set(f.items.map((i) => i.slug)).size === f.items.length, "The same tool is listed twice.");
export type StackItem = z.infer<typeof item>;
export type StackFile = z.infer<typeof stackFile>;
export const emptyStack = (currency: StackCurrency): StackFile => ({ format: "launchlayer.stack", version: 1, currency, items: [] });

export interface StackTool { slug: string; name: string; category: string; tasks: string[]; pricing: string; tagline: string }
export const monthly = (i: Pick<StackItem, "price" | "every">) => (i.every === "year" ? Math.round(i.price / 12) : i.price);

export interface CheckUp {
  perMonth: number;
  perYear: number;
  /** Groups of paid tools that do mostly the same jobs. */
  overlaps: Array<{ tools: StackTool[]; shared: string[]; perMonth: number; /** What stops being paid if only the dearest one stays. */ extra: number }>;
  /** Free or free-plan tools covering a paid tool's jobs. */
  swaps: Array<{ from: StackTool; perMonth: number; to: StackTool; shared: string[] }>;
  /** Most that could be saved a year by keeping one tool from each overlapping group. */
  overlapYear: number;
}

export function checkUp(items: StackItem[], all: StackTool[]): CheckUp {
  const by = new Map(all.map((t) => [t.slug, t]));
  const mine = items.flatMap((i) => { const t = by.get(i.slug); return t ? [{ t, m: monthly(i) }] : []; });
  const perMonth = mine.reduce((n, x) => n + x.m, 0);
  const paid = mine.filter((x) => x.m > 0);
  const shared = (a: StackTool, b: StackTool) => a.tasks.filter((x) => b.tasks.includes(x));
  const same = (a: StackTool, b: StackTool) => shared(a, b).length >= (a.category === b.category ? 1 : 2);

  // Every tool in a group must overlap with every other one, so a chain of loose links is not a group.
  const groups: Array<typeof paid> = [];
  for (const x of [...paid].sort((a, b) => b.m - a.m)) {
    const g = groups.find((g) => g.every((y) => same(x.t, y.t)));
    if (g) g.push(x); else groups.push([x]);
  }
  const overlaps = groups.filter((g) => g.length > 1).map((g) => {
    const sum = g.reduce((n, x) => n + x.m, 0);
    return { tools: g.map((x) => x.t), shared: g.slice(1).reduce((s, x) => s.filter((k) => x.t.tasks.includes(k)), g[0]!.t.tasks), perMonth: sum, extra: sum - Math.max(...g.map((x) => x.m)) };
  });
  const have = new Set(items.map((i) => i.slug));
  const swaps = paid.flatMap(({ t, m }) => {
    const best = all.filter((o) => !have.has(o.slug) && (o.pricing === "free" || o.pricing === "freemium") && shared(t, o).length > 0)
      .map((o) => ({ o, s: shared(t, o).length * 2 + (o.pricing === "free" ? 1 : 0) + (o.category === t.category ? 1 : 0) }))
      .sort((a, b) => b.s - a.s || a.o.name.localeCompare(b.o.name))[0];
    return best ? [{ from: t, perMonth: m, to: best.o, shared: shared(t, best.o) }] : [];
  }).sort((a, b) => b.perMonth - a.perMonth);
  return { perMonth, perYear: perMonth * 12, overlaps, swaps, overlapYear: overlaps.reduce((n, o) => n + o.extra, 0) * 12 };
}

const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
const esc = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
/** Calendar lines may be at most 75 bytes; longer ones continue on the next line after a space. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  const bytes = new TextEncoder();
  for (const ch of line) { if (bytes.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch; }
  return [...out, cur].join("\r\n ");
}
/** A calendar file with a reminder 3 days before each renewal. */
export function renewalCalendar(f: StackFile, names: Map<string, string>, site: string, now = new Date()): string {
  const events = f.items.filter((i) => i.renews && i.price > 0).flatMap((i) => {
    const start = new Date(`${i.renews}T00:00:00Z`);
    const name = names.get(i.slug) ?? i.slug;
    const cost = new Intl.NumberFormat("en", { style: "currency", currency: f.currency }).format(i.price / 100);
    // A plain monthly rule skips short months for the 29th to 31st. This picks the last day that exists.
    const d = start.getUTCDate();
    const days = Array.from({ length: Math.max(0, d - 27) }, (_, k) => 28 + k).join(",");
    const rule = i.every === "year" ? (start.getUTCMonth() === 1 && start.getUTCDate() === 29 ? "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "FREQ=YEARLY") : d > 28 ? `FREQ=MONTHLY;BYMONTHDAY=${days};BYSETPOS=-1` : "FREQ=MONTHLY";
    return ["BEGIN:VEVENT", `UID:${i.slug}-renewal@launchlayer`, `DTSTAMP:${day(now)}T000000Z`, `DTSTART;VALUE=DATE:${day(start)}`, `RRULE:${rule}`, `SUMMARY:${esc(`${name} renews (${cost})`)}`, `DESCRIPTION:${esc(`Still using it? Check your stack: ${site}/checkup`)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`${name} renews in 3 days`)}`, "TRIGGER:-P3D", "END:VALARM", "END:VEVENT"];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LaunchLayer//Stack//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
/** Spreadsheet export. A leading quote stops a cell being run as a formula. */
export function stackCsv(f: StackFile, names: Map<string, string>): string {
  const cell = (v: string | number) => { const s = String(v); const safe = /^[=+\-@\t]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  return [["Tool", "Price", "Currency", "Every", "Monthly", "Renews"], ...f.items.map((i) => [names.get(i.slug) ?? i.slug, (i.price / 100).toFixed(2), f.currency, i.every, (monthly(i) / 100).toFixed(2), i.renews ?? ""])].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
