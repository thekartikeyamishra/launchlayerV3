// File: src/lib/admin-server.ts
// Purpose: Direct database access for the digest jobs. Shares one connection with the rest of the server.
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { adminApp, hasServiceAccount } from "./server/firebase-admin";

export const adminConfigured = (): boolean => hasServiceAccount();
export const adminDb = async (): Promise<Firestore> => getFirestore(await adminApp());
