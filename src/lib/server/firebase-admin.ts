// File: src/lib/server/firebase-admin.ts
// Purpose: Lazy Firebase Admin initialisation. On Firebase App Hosting the server already has an identity,
// so there is no key to copy, leak or renew. Anywhere else it needs one server-only variable.

import "server-only";
import type { App } from "firebase-admin/app";

export interface ServiceAccount { project_id: string; client_email: string; private_key: string }

/** Accepts raw JSON or base64-encoded JSON (easier to paste into hosting dashboards). */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw?.trim()) return null;
  try {
    const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const j = JSON.parse(text) as Partial<ServiceAccount>;
    if (!j.project_id || !j.client_email || !j.private_key) return null;
    return { project_id: j.project_id, client_email: j.client_email, private_key: j.private_key.replace(/\\n/g, "\n") };
  } catch {
    return null;
  }
}

export const serviceAccount = () => parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
/** The project this server runs in, when Google runs it. Both are set by App Hosting itself. */
export function hostedProject(env: Record<string, string | undefined> = process.env): string {
  if (!env.K_SERVICE || !env.FIREBASE_CONFIG) return "";
  try { return String((JSON.parse(env.FIREBASE_CONFIG) as { projectId?: string }).projectId ?? ""); } catch { return ""; }
}
export const hasServiceAccount = () => serviceAccount() !== null || hostedProject() !== "";

export async function adminApp(): Promise<App> {
  const { applicationDefault, cert, getApps, initializeApp } = await import("firebase-admin/app");
  const existing = getApps().find((a) => a.name === "launchlayer");
  if (existing) return existing;
  const sa = serviceAccount();
  if (!sa) {
    const projectId = hostedProject();
    if (!projectId) throw new Error("FIREBASE_SERVICE_ACCOUNT is missing or not valid JSON.");
    return initializeApp({ credential: applicationDefault(), projectId }, "launchlayer");
  }
  return initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }), projectId: sa.project_id }, "launchlayer");
}
