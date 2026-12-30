// File: src/lib/dates.ts
// Purpose: One date format across server and client (fixed locale and zone avoid hydration drift).

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const stamp = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const safe = (f: Intl.DateTimeFormat, iso: string) => { const t = Date.parse(iso); return Number.isNaN(t) ? iso : f.format(t); };
export const formatDay = (iso: string) => safe(day, iso);
export const formatStamp = (iso: string) => `${safe(stamp, iso)} IST`;
