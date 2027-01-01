import { expect, test, vi } from "vitest";
import { calculate, categoryAmount, repeatInput, replaceCategory, suggestCategory, validSplits } from "@/lib/transactionTools";
import { compressReceipt, validReceipts } from "@/lib/receipts";
import { buildBackupPayload, createEmptyData, parseBackup } from "@/lib/storage";
import { computeBalances, monthStats } from "@/lib/selectors";
import { transactionsToCsv } from "@/lib/csv";
import { canRemoveAccount, validInput } from "@/lib/ledger";
import type { Transaction } from "@/types";

const data = createEmptyData();
const ids = new Set(data.categories.map(c => c.id));
const receipt = "data:image/jpeg;base64,/9j/4AAQ/9k=";
const splits = [{ categoryId: "food", amount: 10.15 }, { categoryId: "transport", amount: 5.25 }];
const tx: Transaction = {
  id: "t1", title: "يوم عمل", accountId: "acc-cash", kind: "expense", amount: 15.4,
  date: "2026-09-02", createdAt: "2026-09-02", note: "تفاصيل", splits, receipts: [receipt],
};

test("calculator understands Arabic digits, precedence, percentages, brackets and cents", () => {
  expect(calculate("٢٥ × (٤ + ١٫٥) − ۱۲ ÷ ۳")).toBe(133.5);
  expect(calculate("1,250 + ١٬٠٠٠ × ١٥%")).toBe(1400);
  expect(calculate("0.1 + 0.2")).toBe(0.3);
  expect(calculate("1.005")).toBe(1.01);
  expect(calculate("10.075")).toBe(10.08);
  expect(calculate("١٬٠٠٠٬٠٠٠×٥٪")).toBe(50000);
  expect(calculate("100/3")).toBe(33.33);
  for (const raw of ["", "1+2*", "12,34", "1,23,456", "2.1,111", "10/0", "١ ÷ (٢-٢)", "1 2", "2**2", "alert(1)", "()", "1..2", "3".repeat(101)])
    expect(calculate(raw)).toBeNull();
});

test("history wins over keywords, ignoring deleted categories and unrelated transactions", () => {
  const item = { ...tx, splits: undefined, title: "أوبر ٢", categoryId: "other" };
  expect(suggestCategory("أوبر", data.categories, [])).toBe("transport");
  expect(suggestCategory("صيدلية", data.categories, [])).toBe("health");
  expect(suggestCategory("اوبر", data.categories, [item, item, { ...item, categoryId: "food" }])).toBe("other");
  expect(suggestCategory("اوبر", data.categories, [{ ...item, categoryId: "gone" }, { ...item, kind: "income" }])).toBe("transport");
  expect(suggestCategory("عنوان جديد", data.categories, [])).toBeUndefined();
});

test("a split counts once in the account and month but allocates every category", () => {
  expect(validSplits(splits, 15.4, ids)).toBe(true);
  expect(computeBalances(data.accounts, [tx])[tx.accountId]).toBe(-15.4);
  expect(monthStats([tx], "2026-09")).toMatchObject({
    expense: 15.4, count: 1, expenseCount: 1, byCategory: { food: 10.15, transport: 5.25 },
  });
  expect(categoryAmount(tx, "health")).toBe(0);
  expect(categoryAmount(tx, "transport")).toBe(5.25);
  const csv = transactionsToCsv([tx], data.accounts, data.categories);
  expect(csv.split("\r\n")).toHaveLength(2);
  expect(csv).toContain("(10.15)");
  expect(csv).toContain(",15.4,");
  expect(csv).not.toContain("base64");
  expect(transactionsToCsv([tx], data.accounts, data.categories, "food")).toContain(",10.15,");
});

test("invalid split totals, duplicates, precision and conflicting categories are rejected", () => {
  for (const parts of [[], [splits[0]], [splits[0], splits[0]], [...splits, { categoryId: "extra", amount: 1 }],
    [{ categoryId: "food", amount: 10.151 }, splits[1]], [{ categoryId: "food", amount: 0 }, splits[1]]])
    expect(validSplits(parts, 15.4, ids)).toBe(false);
  const input = repeatInput(tx)!;
  expect(validInput(data, { ...input, categoryId: "food" })).toBe(false);
  expect(validInput(data, { ...input, kind: "income" })).toBe(false);
  expect(validInput(data, { ...input, amount: 15.39 })).toBe(false);
  expect(replaceCategory(tx, "transport", "food")).toMatchObject({ categoryId: "food", splits: undefined, amount: 15.4 });
  expect(replaceCategory(tx, "transport", "home").splits?.[1].categoryId).toBe("home");
});

test("repeat preserves relevant details and drops original identifiers and attachments", () => {
  const next = repeatInput(tx)!;
  expect(next).toMatchObject({ splits, amount: 15.4, note: tx.note });
  expect(next.splits).not.toBe(tx.splits);
  expect(next.date).not.toBe(tx.date);
  expect(next).not.toHaveProperty("id");
  expect(next).not.toHaveProperty("receipts");
  expect(repeatInput({ ...tx, refId: "installment" })).toBeNull();
  expect(repeatInput({ ...tx, kind: "save" })).toBeNull();
});

test("backup accepts older versions and preserves new details without mutating the source", () => {
  for (const version of [undefined, 1, 2, 3]) {
    const previous = { ...data, version, transactions: [{ ...tx, splits: undefined, receipts: undefined, categoryId: "food" }] };
    const restored = parseBackup(JSON.stringify(previous));
    expect(restored.transactions[0]).toMatchObject({ categoryId: "food", amount: 15.4, note: tx.note });
    expect(restored.version).toBe(4);
  }
  const preset = { id: "p1", kind: "transfer" as const, title: "تحويل", amount: 80, accountId: "acc-cash",
    toAccountId: "acc-instapay", note: "مذكرة", icon: "ri-bank-line", color: "#123456" };
  const restored = parseBackup(buildBackupPayload({ ...data, transactions: [tx], presets: [preset] }));
  expect(restored.transactions[0]).toEqual(tx);
  expect(restored.presets[0]).toEqual(preset);
  expect(canRemoveAccount({ ...data, presets: [preset] }, preset.toAccountId)).toBe(false);
  expect(() => parseBackup(JSON.stringify({ ...data, presets: [{ ...preset, toAccountId: "acc-cash" }] }))).toThrow();
  for (const change of [{ splits: [] }, { amount: 15 }, { receipts: ["https://example.org/a.jpg"] }, { receipts: [receipt.repeat(2)] }])
    expect(() => parseBackup(JSON.stringify({ ...data, transactions: [{ ...tx, ...change }] }))).toThrow();
});

test("receipt validation restricts type, size and count", () => {
  expect(validReceipts([receipt, receipt, receipt])).toBe(true);
  expect(validReceipts(Array(4).fill(receipt))).toBe(false);
  expect(validReceipts(["data:image/svg+xml;base64,/9j/4AAQ/9k="])).toBe(false);
  expect(validReceipts(["data:image/jpeg;base64,/9j/" + "x".repeat(300000)])).toBe(false);
  expect(validReceipts(["data:image/jpeg;base64,/9j/AAAA"])).toBe(false);
});

test("receipt compression limits dimensions, retries large output and closes the bitmap", async () => {
  const bitmap = { width: 4000, height: 2000, close: vi.fn() };
  const context = { fillRect: vi.fn(), drawImage: vi.fn() };
  const canvas = {
    getContext: () => context, width: 0, height: 0,
    toDataURL: vi.fn().mockReturnValueOnce("x".repeat(300001)).mockReturnValueOnce(receipt),
  };
  const decode = vi.fn().mockResolvedValue(bitmap);
  vi.stubGlobal("createImageBitmap", decode);
  vi.stubGlobal("document", { createElement: () => canvas });
  try {
    await expect(compressReceipt({ type: "image/png", size: 1000 } as File)).resolves.toBe(receipt);
    expect(context.drawImage).toHaveBeenNthCalledWith(1, bitmap, 0, 0, 1600, 800);
    expect(context.drawImage).toHaveBeenNthCalledWith(2, bitmap, 0, 0, 1280, 640);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
    await expect(compressReceipt({ type: "image/svg+xml", size: 1000 } as File)).rejects.toThrow();
    await expect(compressReceipt({ type: "image/jpeg", size: 16 * 1024 * 1024 } as File)).rejects.toThrow();
    expect(decode).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
