// File: src/lib/server/store.ts
// Purpose: Small document-store port with two adapters: Firestore (Admin SDK) and a local JSON
// file for development. Collections used here are server-only: firestore.rules denies every path
// it does not name, so browsers can never read or write them directly.

import "server-only";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Firestore, Query } from "firebase-admin/firestore";
import { adminApp, hasServiceAccount } from "./firebase-admin";
import { guarded } from "./guard";

export type Doc = Record<string, unknown>;

export interface ListOptions {
  /** One equality filter. With no orderBy this needs no composite index in Firestore. */
  where?: [field: string, value: string | number | boolean];
  orderBy?: string;
  dir?: "asc" | "desc";
  limit?: number;
  /** Adds the document's own ID as `_id`, for older collections that do not store it. */
  withId?: boolean;
}

export interface Store {
  get<T>(col: string, id: string): Promise<T | null>;
  set<T extends object>(col: string, id: string, doc: T): Promise<void>;
  setMany<T extends object>(col: string, docs: Array<{ id: string; doc: T }>): Promise<void>;
  delete(col: string, ids: string[]): Promise<void>;
  list<T>(col: string, opts?: ListOptions): Promise<T[]>;
  /** Number of documents whose field is at least `min`. Cheap: no documents are downloaded. */
  count(col: string, field?: string, min?: string | number): Promise<number>;
  /** Atomic read-modify-write of one document. Return null from `fn` to leave it unchanged. */
  tx<T extends object>(col: string, id: string, fn: (current: T | null) => T | null): Promise<T | null>;
  /**
   * Atomic change of several documents: all of them, or none. Return one entry per document:
   * an object to save, null to delete, undefined to leave alone. Throwing changes nothing.
   */
  txMany(refs: Array<[col: string, id: string]>, fn: (docs: Array<Doc | null>) => Array<Doc | null | undefined>): Promise<void>;
}

export const MAX_LIST = 1000;

/** Sorts and trims in memory when a filter is present, so no composite index is ever required. */
function finish<T>(rows: T[], o: ListOptions): T[] {
  const { orderBy, dir = "desc", limit = MAX_LIST } = o;
  if (orderBy) {
    const key = (r: T) => (r as Doc)[orderBy] as string | number | undefined;
    rows.sort((a, b) => {
      const x = key(a) ?? "";
      const y = key(b) ?? "";
      return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1);
    });
  }
  return rows.slice(0, limit);
}

export class MemoryStore implements Store {
  protected data: Record<string, Record<string, Doc>> = {};
  private queue: Promise<unknown> = Promise.resolve();
  protected load(): void {}
  protected save(): void {}

  /** One operation at a time, so tx() is atomic within the process. */
  private run<T>(fn: () => T): Promise<T> {
    const next = this.queue.then(() => { this.load(); return fn(); });
    this.queue = next.catch(() => undefined);
    return next;
  }
  private col(name: string) { return (this.data[name] ??= {}); }
  private copy<T>(v: unknown): T { return JSON.parse(JSON.stringify(v)) as T; }

  get<T>(col: string, id: string) { return this.run(() => { const d = this.col(col)[id]; return d ? this.copy<T>(d) : null; }); }
  set<T extends object>(col: string, id: string, doc: T) { return this.setMany(col, [{ id, doc }]); }
  setMany<T extends object>(col: string, docs: Array<{ id: string; doc: T }>) {
    return this.run(() => { for (const { id, doc } of docs) this.col(col)[id] = this.copy(doc); this.save(); });
  }
  delete(col: string, ids: string[]) { return this.run(() => { for (const id of ids) delete this.col(col)[id]; this.save(); }); }
  list<T>(col: string, o: ListOptions = {}) {
    return this.run(() => finish(Object.entries(this.col(col)).filter(([, d]) => !o.where || d[o.where[0]] === o.where[1]).map(([id, d]) => this.copy<T>(o.withId ? { ...d, _id: id } : d)), o));
  }
  count(col: string, field?: string, min?: string | number) {
    return this.run(() => Object.values(this.col(col)).filter((d) => !field || min === undefined || (d[field] as string | number) >= min).length);
  }
  tx<T extends object>(col: string, id: string, fn: (c: T | null) => T | null) {
    return this.run(() => {
      const cur = this.col(col)[id];
      const next = fn(cur ? this.copy<T>(cur) : null);
      if (next) { this.col(col)[id] = this.copy(next); this.save(); }
      return next;
    });
  }
  txMany(refs: Array<[string, string]>, fn: (docs: Array<Doc | null>) => Array<Doc | null | undefined>) {
    return this.run(() => {
      const next = fn(refs.map(([c, id]) => { const d = this.col(c)[id]; return d ? this.copy<Doc>(d) : null; }));
      refs.forEach(([c, id], i) => { const n = next[i]; if (n === null) delete this.col(c)[id]; else if (n) this.col(c)[id] = this.copy(n); });
      this.save();
    });
  }
}

/** Development only: keeps data in .localdata/db.json so the studio works without Firebase. */
class FileStore extends MemoryStore {
  constructor(private file: string) { super(); }
  protected override load() {
    try { this.data = JSON.parse(readFileSync(this.file, "utf8")) as typeof this.data; } catch { this.data = {}; }
  }
  protected override save() {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data, null, 1));
    renameSync(`${this.file}.tmp`, this.file);
  }
}

const READ_MS = 8_000;
const WRITE_MS = 15_000;

export class FirestoreStore implements Store {
  constructor(private db: Firestore) {}
  async get<T>(col: string, id: string) {
    const s = await guarded(READ_MS, () => this.db.collection(col).doc(id).get());
    return s.exists ? (s.data() as T) : null;
  }
  set<T extends object>(col: string, id: string, doc: T) { return this.setMany(col, [{ id, doc }]); }
  async setMany<T extends object>(col: string, docs: Array<{ id: string; doc: T }>) {
    for (let i = 0; i < docs.length; i += 400) {
      const batch = this.db.batch();
      for (const { id, doc } of docs.slice(i, i + 400)) batch.set(this.db.collection(col).doc(id), doc);
      await guarded(WRITE_MS, () => batch.commit());
    }
  }
  async delete(col: string, ids: string[]) {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = this.db.batch();
      for (const id of ids.slice(i, i + 400)) batch.delete(this.db.collection(col).doc(id));
      await guarded(WRITE_MS, () => batch.commit());
    }
  }
  async list<T>(col: string, o: ListOptions = {}) {
    let q: Query = this.db.collection(col);
    if (o.where) q = q.where(o.where[0], "==", o.where[1]).limit(MAX_LIST);
    else {
      if (o.orderBy) q = q.orderBy(o.orderBy, o.dir ?? "desc");
      q = q.limit(o.limit ?? MAX_LIST);
    }
    return finish((await guarded(READ_MS, () => q.get())).docs.map((d) => (o.withId ? { ...d.data(), _id: d.id } : d.data()) as T), o);
  }
  async count(col: string, field?: string, min?: string | number) {
    let q: Query = this.db.collection(col);
    if (field && min !== undefined) q = q.where(field, ">=", min);
    return (await guarded(READ_MS, () => q.count().get())).data().count;
  }
  tx<T extends object>(col: string, id: string, fn: (c: T | null) => T | null) {
    const ref = this.db.collection(col).doc(id);
    return guarded(WRITE_MS, () => this.db.runTransaction(async (t) => {
      const s = await t.get(ref);
      const next = fn(s.exists ? (s.data() as T) : null);
      if (next) t.set(ref, next);
      return next;
    }));
  }
  async txMany(refs: Array<[string, string]>, fn: (docs: Array<Doc | null>) => Array<Doc | null | undefined>) {
    const at = refs.map(([c, id]) => this.db.collection(c).doc(id));
    await guarded(WRITE_MS, () => this.db.runTransaction(async (t) => {
      const next = fn((await t.getAll(...at)).map((s) => (s.exists ? (s.data() as Doc) : null)));
      at.forEach((ref, i) => { const n = next[i]; if (n === null) t.delete(ref); else if (n) t.set(ref, n); });
    }));
  }
}

/** True only under `next dev` with LOCAL_STUDIO=1. Compiled out of production builds. */
export const isLocalStudio = () => process.env.NODE_ENV === "development" && process.env.LOCAL_STUDIO === "1";

export class NotConfiguredError extends Error {
  constructor() { super("The server is missing FIREBASE_SERVICE_ACCOUNT."); }
}

const g = globalThis as { __llStore?: Store };

export function storeReady(): boolean {
  return isLocalStudio() || hasServiceAccount();
}

export async function getStore(): Promise<Store> {
  if (g.__llStore) return g.__llStore;
  if (isLocalStudio()) return (g.__llStore = new FileStore(join(process.cwd(), ".localdata", "db.json")));
  if (!hasServiceAccount()) throw new NotConfiguredError();
  const { getFirestore } = await import("firebase-admin/firestore");
  const db = getFirestore(await adminApp());
  try { db.settings({ ignoreUndefinedProperties: true }); } catch { /* already initialised in this process */ }
  return (g.__llStore = new FirestoreStore(db));
}
