import { openDB } from "idb";
import type { FinanceData } from "@/types";
import { parseBackup, STORAGE_KEY } from "./storage";

export interface Snapshot {
  data: FinanceData;
  base: string | null;
  dirty: boolean;
  revision: number;
}

function database() {
  return openDB("masrofy-vault", 1, {
    upgrade(db) { db.createObjectStore("vaults"); },
  });
}

export async function readVault(owner: string, previous = false): Promise<Snapshot | null> {
  const db = await database();
  try {
    const entry = await db.get("vaults", previous ? owner + ":previous" : owner);
    if (!entry) return null;
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: entry.iv, additionalData: new TextEncoder().encode(owner) },
      entry.key, entry.cipher,
    );
    const snapshot = JSON.parse(new TextDecoder().decode(plain));
    return { ...snapshot, data: parseBackup(JSON.stringify(snapshot.data)) };
  } finally { db.close(); }
}

export async function writeVault(owner: string, snapshot: Snapshot, checkpoint = false) {
  parseBackup(JSON.stringify(snapshot.data));
  const next = { ...snapshot, revision: snapshot.revision + 1 };
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(owner) },
    key, new TextEncoder().encode(JSON.stringify(next)),
  );
  const db = await database();
  try {
    const tx = db.transaction("vaults", "readwrite");
    const previous = await tx.store.get(owner);
    if ((previous?.revision ?? 0) !== snapshot.revision) {
      throw new Error("تغيرت البيانات في تبويب آخر. نزّل تعديلاتك ثم أعد تحميل الصفحة.");
    }
    if (checkpoint && previous) await tx.store.put(previous, owner + ":previous");
    await tx.store.put({ key, iv, cipher, revision: next.revision }, owner);
    await tx.done;
    return next;
  } finally { db.close(); }
}

export function readLegacy() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === null ? null : parseBackup(raw);
}

export function reconciliation(local: Snapshot | null, remote: FinanceData | null, stamp: string | null) {
  if (!local) return remote ? "pull" : "empty";
  if (remote && JSON.stringify(local.data) === JSON.stringify(remote)) return "equal";
  if (local.base !== stamp) {
    if (local.dirty || !remote || !local.base) return "conflict";
    return "pull";
  }
  return local.dirty ? "push" : "equal";
}
