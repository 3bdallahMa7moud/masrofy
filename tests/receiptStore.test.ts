// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, expect, test, vi } from "vitest";
import { createEmptyData, parseBackup } from "@/lib/storage";
import { countReceiptBlobs, detachInlineReceipts, getReceiptBlob, inlineReceiptStats } from "@/lib/receiptStore";

afterEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
});

test("detachInlineReceipts moves base64 images into IndexedDB blob store and shrinks JSON payload", async () => {
  const sample = "data:image/jpeg;base64,/9j/4AAQ/9k=";
  const data = createEmptyData();
  data.transactions.push({
    id: "tx-1",
    kind: "expense",
    amount: 120,
    title: "سوبرماركت",
    accountId: "acc-cash",
    date: "2027-01-01T10:00:00Z",
    createdAt: "2027-01-01T10:00:00Z",
    receipts: [sample],
  });

  expect(inlineReceiptStats(data).count).toBe(1);
  const { nextData, moved } = await detachInlineReceipts(data);
  expect(moved).toBe(1);
  expect(nextData.transactions[0].receipts).toBeUndefined();
  expect(nextData.transactions[0].receiptIds).toHaveLength(1);
  expect(await countReceiptBlobs()).toBe(1);
  const id = nextData.transactions[0].receiptIds![0];
  expect(await getReceiptBlob(id)).toBe(sample);
  // Ensure resulting JSON still passes full schema validation
  expect(parseBackup(JSON.stringify(nextData)).transactions[0].receiptIds).toEqual([id]);
});
