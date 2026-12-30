// File: src/lib/analytics.ts
// Purpose: Versioned first-party analytics events (Ch. 16) + GA4 forwarding.
// Privacy: only the event's name and how often are kept on our side. Events wait a few seconds and
// leave together, so a visit costs one small request. Fire-and-forget, never blocks UX.

export const EVENTS = [
  "page.viewed.v1",
  "demand_post.created.v1",
  "demand_post.voted.v1",
  "demand_post.unvoted.v1",
  "demand_post.followed.v1",
  "demand_post.shared.v1",
  "hero.searched.v1",
  "demand_post.unfollowed.v1",
  "demand_comment.created.v1",
  "demand_claim.created.v1",
  "content.reported.v1",
  "auth.signed_up.v1",
  "auth.signed_in.v1",
  "verified_creator.requested.v1",
  "tool.saved.v1",
  "tool.unsaved.v1",
  "tool.visited.v1",
  "tool.reviewed.v1",
  "tool.submitted.v1",
  "tool.reported.v1",
  "pwa.install_clicked.v1",
  "article.shared.v1",
  "question.asked.v1",
  "listing.claimed.v1",
  "sponsor.requested.v1",
  "checkout.started.v1",
  "interests.saved.v1",
  "circle.joined.v1",
  "stack.helpful.v1",
  "stack.created.v1",
  "stack.shared.v1",
  "tour.started.v1",
  "tour.finished.v1",
  "quickpick.shown.v1",
  "checkup.finished.v1",
  "world.entered.v1",
  "outcome.answered.v1",
  "film.played.v1",
  "film.finished.v1",
  "checkback.answered.v1",
  "tool.submit_join.v1",
  "need.tapped.v1",
  "need.arrived.v1",
  "need.joined.v1",
  "film.cta_clicked.v1",
  "tool.saved_on_device.v1",
] as const;
export type EventName = (typeof EVENTS)[number];

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

let waiting: Partial<Record<EventName, number>> = {};
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;

function flush(): void {
  clearTimeout(timer);
  timer = undefined;
  if (!Object.keys(waiting).length) return;
  const body = JSON.stringify(waiting);
  waiting = {};
  try { if (!navigator.sendBeacon?.("/api/e", body)) void fetch("/api/e", { method: "POST", body, keepalive: true }).catch(() => undefined); } catch { /* counting must never affect the page */ }
}

export function logEvent(name: EventName, props: Record<string, string | number | boolean> = {}): void {
  try {
    if (typeof window === "undefined") return;
    window.gtag?.("event", name, props);
    if (name === "page.viewed.v1") return; // page views go to GA only
    waiting[name] = Math.min(50, (waiting[name] ?? 0) + 1);
    if (!listening) { listening = true; document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); }); }
    timer ??= setTimeout(flush, 10_000);
  } catch {
    // Analytics must never break the product.
  }
}
