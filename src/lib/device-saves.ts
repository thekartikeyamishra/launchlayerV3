// File: src/lib/device-saves.ts
// Purpose: Saving works before signing up. Tools are kept on the device, then moved to the account.
const KEY = "ll.saves.v1";
export const DEVICE_EVENT = "ll-device-saves";
export interface DeviceSave { slug: string; name: string }
export const MAX_DEVICE = 30;

export function readDeviceSaves(): DeviceSave[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown; return Array.isArray(v) ? v.filter((x): x is DeviceSave => typeof x?.slug === "string" && typeof x?.name === "string").slice(0, MAX_DEVICE) : []; } catch { return []; }
}
export function writeDeviceSaves(list: DeviceSave[]): boolean {
  try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_DEVICE))); else localStorage.removeItem(KEY); window.dispatchEvent(new Event(DEVICE_EVENT)); return true; } catch { return false; }
}
/** Returns whether the tool is saved now, or null when this browser cannot store anything. */
export function toggleDeviceSave(t: DeviceSave): boolean | null {
  const list = readDeviceSaves();
  const had = list.some((x) => x.slug === t.slug);
  return writeDeviceSaves(had ? list.filter((x) => x.slug !== t.slug) : [{ slug: t.slug, name: t.name }, ...list]) ? !had : null;
}
/** After signing in: copy to the account, then clear only what was really copied. */
export async function moveToAccount(): Promise<number> {
  const list = readDeviceSaves();
  if (!list.length) return 0;
  const { setToolSaved } = await import("./db");
  const { ApiError } = await import("./community-client");
  const left: DeviceSave[] = [];
  for (const t of list) { try { await setToolSaved(t.slug, true); } catch (e) { if (!(e instanceof ApiError && e.status === 404)) left.push(t); /* 404: the tool left the directory */ } }
  writeDeviceSaves(left);
  return list.length - left.length;
}
