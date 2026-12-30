// File: src/lib/admin-server.ts
// Purpose: Firebase Admin SDK for trusted server jobs only (weekly digest, unsubscribe).
// Credentials come from FIREBASE_SERVICE_ACCOUNT (the service-account JSON, raw or base64).
// Never import this from client components.
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let app: App | null = null;

export function adminConfigured(): boolean {
  return Boolean(process.env.FIREBASE_SERVICE_ACCOUNT);
}

export function adminDb(): Firestore {
  if (!app) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set.");
    const json = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const creds = JSON.parse(json) as { project_id: string; client_email: string; private_key: string };
    app = getApps().find((a) => a.name === "server") ?? initializeApp({ credential: cert({ projectId: creds.project_id, clientEmail: creds.client_email, privateKey: creds.private_key }) }, "server");
  }
  return getFirestore(app);
}
