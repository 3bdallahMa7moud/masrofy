import type { Category, ExpensePart, Transaction } from "@/types";
import { digits, suggestCategory } from "@/lib/transactionTools";
import { pad2 } from "@/lib/format";

export interface ReceiptLineItem {
  label: string;
  amount: number;
  categoryId?: string;
}

export interface ParsedReceipt {
  amount: number | null;
  title: string;
  dateYmd: string | null;
  categoryId?: string;
  splits?: ExpensePart[];
  items: ReceiptLineItem[];
  rawText: string;
}

const TOTAL_KEYWORDS =
  /(?:الاجمالي|الإجمالي|اجمالي|إجمالي|المجموع|الصافي|المطلوب|المدفوع|إجمالى|اجمالى|grand\s*total|net\s*total|total\s*due|amount\s*due|total|balance\s*due|sum)/i;

const SKIP_TOTAL_LINE =
  /(?:subtotal|sub\s*total|الفرعي|قبل\s*الضريب|vat|tax|ضريب|خصم|discount|change|الباقي|نقدي\s*مدفوع|cash\s*tendered)/i;

const BOILERPLATE_TITLE =
  /(?:tax|vat|invoice|receipt|tel|phone|mobile|www\.|http|date|time|cashier|branch|فاتور|ضريب|تليفون|موبايل|التاريخ|الوقت|فرع|سجل\s*تجاري|بطاقه\s*ضريبيه|مرحبا|welcome|thank)/i;

function extractNumbers(line: string): number[] {
  const cleaned = digits(line).replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
  const matches = cleaned.match(/\d+(?:\.\d{1,2})?/g) ?? [];
  return matches
    .map((m) => Number(m))
    .filter((n) => Number.isFinite(n) && n > 0 && n < 10_000_000);
}

function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

function extractReceiptDate(text: string): string | null {
  const normalized = digits(text);
  const iso = normalized.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (iso) {
    return `${iso[1]}-${pad2(Number(iso[2]))}-${pad2(Number(iso[3]))}`;
  }
  const dmy = normalized.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2}|\d{2})\b/);
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}`;
  }
  return null;
}

/**
 * Pure deterministic parser turning raw Arabic/English OCR text into structured transaction fields
 * + smart split suggestions whenever line items map cleanly across 2+ categories.
 */
export function parseReceiptText(
  rawText: string,
  categories: Category[],
  transactions: Transaction[],
): ParsedReceipt {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // 1. Detect Total Amount (prioritize explicit Total lines from bottom up)
  let totalAmount: number | null = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (TOTAL_KEYWORDS.test(line) && !SKIP_TOTAL_LINE.test(line)) {
      const nums = extractNumbers(line);
      if (nums.length) {
        totalAmount = roundCents(nums[nums.length - 1]);
        break;
      }
    }
  }

  // Fallback: largest plausible currency amount with decimals or currency tag
  if (totalAmount === null) {
    const candidates: number[] = [];
    for (const line of lines) {
      if (/(?:tel|phone|mobile|رقم|سجل|ضريب|تليفون)/i.test(line)) continue;
      const cleaned = digits(line).replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
      const tagged = cleaned.match(/(?:egp|le|ج\.?م|جنيه)?\s*(\d+(?:\.\d{1,2}))\s*(?:egp|le|ج\.?م|جنيه)?/gi) ?? [];
      for (const t of tagged) {
        const val = Number(t.replace(/[^\d.]/g, ""));
        if (Number.isFinite(val) && val > 0 && val < 500_000) candidates.push(val);
      }
    }
    if (candidates.length) {
      totalAmount = roundCents(Math.max(...candidates));
    } else {
      const allNums = lines.flatMap((l) => (/(?:20\d{2}|01\d{9})/.test(digits(l)) ? [] : extractNumbers(l)));
      if (allNums.length) totalAmount = roundCents(Math.max(...allNums));
    }
  }

  // 2. Detect Merchant / Title from top lines
  let title = "";
  for (const line of lines.slice(0, 6)) {
    const textOnly = digits(line).replace(/[\d.,:/\\\-_*#]+/g, " ").replace(/\s+/g, " ").trim();
    if (textOnly.length >= 3 && textOnly.length <= 45 && !BOILERPLATE_TITLE.test(line) && !TOTAL_KEYWORDS.test(line)) {
      title = textOnly;
      break;
    }
  }
  if (!title) title = "فاتورة ممسوحة";

  // 3. Extract Line Items & suggest category splits
  const items: ReceiptLineItem[] = [];
  for (const line of lines) {
    if (TOTAL_KEYWORDS.test(line) || SKIP_TOTAL_LINE.test(line) || BOILERPLATE_TITLE.test(line)) continue;
    const nums = extractNumbers(line);
    if (!nums.length) continue;
    const price = roundCents(nums[nums.length - 1]);
    if (totalAmount && price >= totalAmount) continue;
    const label = digits(line).replace(/[\d.,:/\\\-_*#]+/g, " ").replace(/(?:egp|le|ج\.?م|جنيه)/gi, " ").replace(/\s+/g, " ").trim();
    if (label.length < 2) continue;
    const categoryId = suggestCategory(label, categories, transactions);
    items.push({ label, amount: price, categoryId });
  }

  // Build valid ExpensePart[] splits if 2+ distinct categories match line items
  let splits: ExpensePart[] | undefined;
  if (totalAmount && items.length >= 2) {
    const byCat = new Map<string, number>();
    let matchedSum = 0;
    for (const item of items) {
      if (!item.categoryId) continue;
      byCat.set(item.categoryId, roundCents((byCat.get(item.categoryId) || 0) + item.amount));
      matchedSum = roundCents(matchedSum + item.amount);
    }
    if (byCat.size >= 2 && matchedSum > 0) {
      const remainder = roundCents(totalAmount - matchedSum);
      const entries = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]);
      if (Math.abs(remainder) <= 0.05) {
        entries[0][1] = roundCents(entries[0][1] + remainder);
        splits = entries.map(([categoryId, amount]) => ({ categoryId, amount }));
      } else if (remainder > 0 && matchedSum / totalAmount >= 0.45) {
        const fallbackCat = categories.find((c) => c.id === "shopping" && !byCat.has(c.id))
          ?? categories.find((c) => c.id === "other" && !byCat.has(c.id))
          ?? categories.find((c) => !byCat.has(c.id));
        if (fallbackCat) {
          splits = [...entries.map(([categoryId, amount]) => ({ categoryId, amount })), { categoryId: fallbackCat.id, amount: remainder }];
        } else {
          entries[0][1] = roundCents(entries[0][1] + remainder);
          splits = entries.map(([categoryId, amount]) => ({ categoryId, amount }));
        }
      }
      // Guarantee exact cent-level equality with totalAmount
      if (splits) {
        const totalCents = Math.round(totalAmount * 100);
        const sumCents = splits.reduce((s, p) => s + Math.round(p.amount * 100), 0);
        if (sumCents !== totalCents) {
          splits[0] = { ...splits[0], amount: (Math.round(splits[0].amount * 100) + (totalCents - sumCents)) / 100 };
        }
        if (splits.some((p) => p.amount <= 0)) splits = undefined;
      }
    }
  }

  const categoryId = !splits
    ? suggestCategory(title, categories, transactions) ?? items.find((i) => i.categoryId)?.categoryId ?? categories[0]?.id
    : undefined;

  return {
    amount: totalAmount,
    title,
    dateYmd: extractReceiptDate(rawText),
    categoryId,
    splits,
    items: items.slice(0, 12),
    rawText,
  };
}

/**
 * Lazy-loads tesseract.js ONLY when invoked (zero initial bundle impact)
 * and runs Arabic + English OCR 100% locally inside a browser Web Worker.
 */
export async function scanReceiptImage(
  image: string | File | Blob,
  onProgress?: (pct: number, status: string) => void,
): Promise<string> {
  onProgress?.(5, "جارٍ تجهيز محرك القراءة المحلي…");
  const Tesseract = await import("tesseract.js");
  const worker = await Tesseract.createWorker(["ara", "eng"], undefined, {
    logger: (msg) => {
      if (typeof msg.progress === "number") {
        const pct = Math.min(99, Math.max(8, Math.round(msg.progress * 100)));
        const label =
          msg.status === "recognizing text"
            ? "جارٍ قراءة الفاتورة محلياً…"
            : "جارٍ تحميل نموذج اللغة محلياً…";
        onProgress?.(pct, label);
      }
    },
  });
  try {
    const result = await worker.recognize(image);
    onProgress?.(100, "اكتملت القراءة");
    return result.data.text || "";
  } finally {
    await worker.terminate();
  }
}
