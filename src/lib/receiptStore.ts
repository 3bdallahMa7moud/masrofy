import { openDB } from "idb";
import type { FinanceData } from "@/types";
import { uid } from "@/lib/format";

const DB_NAME = "masrofy-receipts";
const STORE = "blobs";

function openReceiptDb() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    },
  });
}

export async function putReceiptBlob(dataUrl: string, id = uid("rcpt")): Promise<string> {
  const db = await openReceiptDb();
  try {
    await db.put(STORE, dataUrl, id);
    return id;
  } finally {
    db.close();
  }
}

export async function getReceiptBlob(id: string): Promise<string | undefined> {
  const db = await openReceiptDb();
  try {
    const val = await db.get(STORE, id);
    return typeof val === "string" ? val : undefined;
  } finally {
    db.close();
  }
}

export async function deleteReceiptBlob(id: string): Promise<void> {
  const db = await openReceiptDb();
  try {
    await db.delete(STORE, id);
  } finally {
    db.close();
  }
}

export async function countReceiptBlobs(): Promise<number> {
  const db = await openReceiptDb();
  try {
    return await db.count(STORE);
  } finally {
    db.close();
  }
}

export function inlineReceiptStats(data: FinanceData): { count: number; approxKb: number } {
  let count = 0;
  let bytes = 0;
  for (const tx of data.transactions) {
    for (const r of tx.receipts ?? []) {
      count++;
      bytes += r.length;
    }
  }
  return { count, approxKb: Math.round(bytes / 1024) };
}

/**
 * Moves inline base64 receipts off transactions into the standalone IndexedDB `receipt_blobs` store,
 * replacing them with lightweight `receiptIds` references to shrink JSON backups and cloud sync payloads.
 */
export async function detachInlineReceipts(data: FinanceData): Promise<{ nextData: FinanceData; moved: number }> {
  let moved = 0;
  const transactions = [];
  for (const tx of data.transactions) {
    if (!tx.receipts?.length) {
      transactions.push(tx);
      continue;
    }
    const ids = [...(tx.receiptIds ?? [])];
    for (const dataUrl of tx.receipts) {
      const id = await putReceiptBlob(dataUrl);
      ids.push(id);
      moved++;
    }
    transactions.push({
      ...tx,
      receipts: undefined,
      receiptIds: ids.slice(0, 3),
    });
  }
  return { nextData: { ...data, transactions }, moved };
}
