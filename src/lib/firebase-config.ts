// File: src/lib/firebase-config.ts
// Purpose: Public Firebase settings, without loading the SDK.

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function assertFirebaseConfigured(): string | null {
  // Read from firebaseConfig: Next.js only inlines NEXT_PUBLIC_* written out in full, so a dynamic
  // process.env[name] lookup is always undefined in the browser.
  const required = { NEXT_PUBLIC_FIREBASE_API_KEY: firebaseConfig.apiKey, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: firebaseConfig.authDomain, NEXT_PUBLIC_FIREBASE_PROJECT_ID: firebaseConfig.projectId, NEXT_PUBLIC_FIREBASE_APP_ID: firebaseConfig.appId };
  const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
  return missing.length > 0 ? `Missing environment variables: ${missing.join(", ")}` : null;
}
