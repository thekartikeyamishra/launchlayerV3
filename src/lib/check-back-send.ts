// File: src/lib/check-back-send.ts
// Purpose: Sends answers kept on the device to the account. Only what was accepted is cleared.
import { load, save } from "./check-back";
import { api, ApiError } from "./community-client";

export async function sendWaiting(): Promise<number> {
  let n = 0;
  for (const w of load().waiting) {
    try { await api("/api/community", { action: "outcome", slug: w.slug, answer: w.answer, ...(w.task ? { task: w.task } : {}) }); n++; }
    // Refused for good (the tool is gone): drop it. Anything else waits for the next visit.
    catch (e) { if (!(e instanceof ApiError && e.status === 404)) continue; }
    const m = load();
    save({ ...m, waiting: m.waiting.filter((x) => !(x.slug === w.slug && x.task === w.task)) });
  }
  return n;
}
