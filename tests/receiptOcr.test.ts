import { expect, test } from "vitest";
import { createEmptyData } from "@/lib/storage";
import { parseReceiptText } from "@/lib/receiptOcr";

test("parseReceiptText reads Arabic supermarket receipt with Arabic-Indic digits and splits categories cleanly", () => {
  const data = createEmptyData();
  const sample = `
    كارفور ماركت
    التاريخ 15/12/2026
    قهوه وشاي 420.00
    دواء صيدليه 325.50
    مواصلات توصيل 100.00
    الفرعي 845.50
    الإجمالي: ١٬٢٤٥٫٥٠ ج.م
  `;

  const parsed = parseReceiptText(sample, data.categories, []);
  expect(parsed.title).toContain("كارفور");
  expect(parsed.amount).toBe(1245.5);
  expect(parsed.dateYmd).toBe("2026-12-15");
  expect(parsed.splits).toBeDefined();
  expect(parsed.splits!.length).toBeGreaterThanOrEqual(2);
  const splitSum = parsed.splits!.reduce((s, p) => s + Math.round(p.amount * 100), 0);
  expect(splitSum).toBe(124550);
});

test("parseReceiptText reads English POS receipt with grand total and skips subtotal/tax", () => {
  const data = createEmptyData();
  const sample = `
    STARBUCKS CAIRO
    Date: 2027-01-01
    Latte Coffee 180.00
    Croissant 120.00
    SUBTOTAL 300.00
    VAT 14% 42.00
    GRAND TOTAL 342.00 EGP
  `;

  const parsed = parseReceiptText(sample, data.categories, []);
  expect(parsed.title).toBe("STARBUCKS CAIRO");
  expect(parsed.amount).toBe(342);
  expect(parsed.dateYmd).toBe("2027-01-01");
  expect(parsed.categoryId).toBeTruthy();
});
