// File: src/lib/server/audit.ts
// Purpose: Append-only record of who did what in the studio.

import "server-only";
import type { Actor } from "./api";
import type { Store } from "./store";

export interface AuditEntry { id: string; at: string; uid: string; name: string; role: string; action: string; target: string; detail: string }

export async function audit(store: Store, actor: Actor, action: string, target: string, detail = ""): Promise<void> {
  const at = new Date().toISOString();
  const id = `${at.replace(/\D/g, "")}-${crypto.randomUUID().slice(0, 8)}`;
  await store.set<AuditEntry>("auditLogs", id, { id, at, uid: actor.uid, name: actor.name, role: actor.role ?? "member", action, target, detail: detail.slice(0, 500) });
}
