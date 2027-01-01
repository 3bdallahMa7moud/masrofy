import type { Category, ExpensePart, QuickPreset, Transaction, TransactionInput } from "@/types";

export function digits(text: string) {
  return text.replace(/[٠-٩۰-۹]/g, n => String(n.charCodeAt(0) & 15))
    .replace(/[٫،]/g, ".").replace(/٪/g, "%")
    .replace(/[\d.,٬]+/g, token => /^\d{1,3}(?:[٬,]\d{3})+(?:\.\d+)?$/.test(token)
      ? token.replace(/[٬,]/g, "") : token);
}

// Small arithmetic grammar for a money input. Never execute the input as JavaScript.
export function calculate(raw: string): number | null {
  const text = digits(raw.trim()).replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-");
  if (!text || text.length > 100 || /[\d.]\s+[\d.]/.test(text)) return null;
  const input = text.replace(/\s/g, "");
  let index = 0;
  function atom(): number {
    if (input[index] === "-") { index++; return -atom(); }
    let value: number;
    if (input[index] === "(") {
      index++;
      value = sum();
      if (input[index++] !== ")") return NaN;
    } else {
      const match = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(input.slice(index));
      if (!match) return NaN;
      index += match[0].length;
      value = Number(match[0]);
    }
    if (input[index] === "%") { index++; return value / 100; }
    return value;
  }
  function product() {
    let result = atom();
    while (input[index] === "*" || input[index] === "/") {
      const op = input[index++];
      const factor = atom();
      if (op === "/" && !factor) return NaN;
      result = op === "*" ? result * factor : result / factor;
    }
    return result;
  }
  function sum(): number {
    let result = product();
    while (input[index] === "+" || input[index] === "-") {
      const op = input[index++];
      const term = product();
      result = op === "+" ? result + term : result - term;
    }
    return result;
  }
  const value = sum();
  const scaled = value * 100;
  const cents = Math.round(scaled + Math.min(1e-7, Math.abs(scaled) * Number.EPSILON));
  return index === input.length && Number.isSafeInteger(cents) ? cents / 100 : null;
}

export function validSplits(parts: unknown, amount: number, ids: Set<string>): parts is ExpensePart[] {
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > ids.size) return false;
  const seen = new Set<string>();
  let total = 0;
  for (const part of parts) {
    if (!part || !ids.has(part.categoryId) || seen.has(part.categoryId)) return false;
    seen.add(part.categoryId);
    const cents = Math.round(part.amount * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents / 100 !== part.amount) return false;
    total += cents;
  }
  return Number.isSafeInteger(total) && total / 100 === amount;
}

export function categoryAmount(tx: Transaction, id: string) {
  if (tx.splits) return tx.splits.find(s => s.categoryId === id)?.amount ?? 0;
  return tx.categoryId === id ? tx.amount : 0;
}

export function replaceCategory<T extends { categoryId?: string; splits?: ExpensePart[] }>(item: T, id: string, fallback?: string): T {
  if (!item.splits?.some(part => part.categoryId === id)) {
    return item.categoryId === id ? { ...item, categoryId: fallback } : item;
  }
  if (!fallback) return item;
  const cents = new Map<string, number>();
  for (const part of item.splits) {
    const key = part.categoryId === id ? fallback : part.categoryId;
    cents.set(key, (cents.get(key) ?? 0) + Math.round(part.amount * 100));
  }
  const splits = Array.from(cents, ([categoryId, amount]) => ({ categoryId, amount: amount / 100 }));
  return splits.length > 1 ? { ...item, splits } : { ...item, categoryId: fallback, splits: undefined };
}

export function repeatInput(tx: Transaction | QuickPreset): TransactionInput | null {
  if (("refId" in tx && tx.refId) || (tx.kind !== "expense" && tx.kind !== "income" && tx.kind !== "transfer")) return null;
  return {
    title: tx.title, kind: tx.kind, amount: tx.amount, accountId: tx.accountId,
    toAccountId: tx.toAccountId, note: tx.note, categoryId: tx.categoryId,
    splits: tx.splits?.map(part => ({ ...part })), date: new Date().toISOString(),
  };
}

const words: Record<string, string> = {
  food: "اكل طعام فطار افطار غداء غدا عشاء عشا مطعم سندوتش ساندوتش عصير قهوه كافيه شاي قهوة كشري بيتزا برجر",
  transport: "مواصلات بنزين مترو اوبر كريم تاكسي ميكروباص باص قطار اتوبيس ديزل توصيل",
  education: "كورس كورسات دروس كتب مدرسه تدريب",
  university: "جامعه كليه محاضره",
  clothes: "ملابس هدوم قميص بنطلون جزمه حذاء",
  internet: "انترنت نت اتصالات باقه رصيد موبايل فودافون واي",
  subscriptions: "اشتراك اشتراكات نتفليكس سبوتيفاي netflix spotify",
  shopping: "تسوق مشتريات امازون جوميا",
  health: "صحه صيدليه دواء ادويه دكتور مستشفي كشف علاج تحاليل",
  entertainment: "ترفيه سينما العاب خروجه",
  home: "ايجار كهرباء كهربا غاز مياه ميه بقاله منزل بيت سوبرماركت",
};

function normalize(text: string) {
  return text.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[ً-ْـ]/g, "").replace(/[^\p{L}]+/gu, " ").trim();
}

export function suggestCategory(title: string, categories: Category[], transactions: Transaction[]) {
  const key = normalize(title);
  if (key.length < 2) return undefined;
  const counts = new Map<string, number>();
  const available = new Set(categories.map(c => c.id));
  for (const tx of transactions) {
    if (tx.kind === "expense" && tx.categoryId && available.has(tx.categoryId) && normalize(tx.title) === key)
      counts.set(tx.categoryId, (counts.get(tx.categoryId) || 0) + 1);
  }
  if (counts.size) return [...counts].sort((a, b) => b[1] - a[1])[0][0];
  const tokens = key.split(" ").map(word => word.replace(/^ال/, ""));
  const direct = categories.find(c => key === normalize(c.name) || tokens.includes(normalize(c.name).replace(/^ال/, "")));
  if (direct) return direct.id;
  for (const token of tokens) {
    const id = Object.keys(words).find(id => available.has(id) && words[id].split(" ").includes(token));
    if (id) return id;
  }
}
