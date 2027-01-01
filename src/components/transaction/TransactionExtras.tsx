import { useState } from "react";
import { Input, Select } from "@/components/ui/Field";
import type { Category } from "@/types";
import { calculate } from "@/lib/transactionTools";
import { MAX_RECEIPTS, compressReceipt } from "@/lib/receipts";
import { formatMoney } from "@/lib/format";

export function AmountField({ value, change }: { value: string; change: (s: string) => void }) {
  const [expanded, expand] = useState(false);
  const result = calculate(value);
  function press(key: string) {
    if (key === "C") change("");
    else if (key === "⌫") change(value.slice(0, -1));
    else if (key === "=") {
      if (result !== null) change(String(result));
    } else if (value.length < 100) change(value + key);
  }
  return (
    <div className="rounded-2xl border border-background-200 bg-background-100/60 p-3">
      <label htmlFor="tx-amount" className="mb-1 block text-center text-xs text-foreground-500">المبلغ بالجنيه المصري</label>
      <div className="flex items-center gap-2">
        <button type="button" className="tool-button" aria-expanded={expanded} aria-label="الحاسبة" onClick={() => expand(!expanded)}>
          <i className="ri-calculator-line" />
        </button>
        <input id="tx-amount" dir="ltr" inputMode="decimal" maxLength={100} value={value}
          onChange={e => change(e.target.value)} onKeyDown={e => {
            if (e.key === "Enter" || e.key === "=") { e.preventDefault(); press("="); }
          }} placeholder="0"
          className="min-w-0 flex-1 bg-transparent text-center font-heading text-2xl font-semibold tabular-nums text-foreground-950" />
        <span className="text-sm text-foreground-500">ج.م</span>
      </div>
      {value && value !== String(result) && (
        <p className="mt-1 text-center text-xs text-primary-700 tabular-nums" aria-live="polite">
          {result === null ? "أكمل العملية الحسابية" : "الناتج " + formatMoney(result)}
        </p>
      )}
      {expanded && <div dir="ltr" className="money-keys">
        {["C", "(", ")", "⌫", "7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", ".", "0", "%", "+"].map(key =>
          <button type="button" key={key} onClick={() => press(key)}>{key}</button>)}
        <button type="button" disabled={result === null} onClick={() => { press("="); expand(false); }}>استخدام الناتج</button>
      </div>}
    </div>
  );
}

export type PartDraft = { categoryId: string; amount: string };
export function SplitFields({ parts, change, categories, total }: {
  parts: PartDraft[];
  change: (items: PartDraft[]) => void;
  categories: Category[];
  total: number;
}) {
  const cents = Math.round(total * 100);
  const remaining = cents - parts.reduce((sum, p) => sum + Math.round((calculate(p.amount) ?? 0) * 100), 0);
  const next = categories.find(c => !parts.some(p => p.categoryId === c.id));
  function update(index: number, patch: Partial<PartDraft>) {
    change(parts.map((p, i) => i === index ? { ...p, ...patch } : p));
  }
  function divide() {
    change(parts.map((p, i) => ({
      ...p, amount: String((Math.floor(cents / parts.length) + Number(i < cents % parts.length)) / 100),
    })));
  }
  return (
    <div className="space-y-2 rounded-xl border border-background-200 p-3">
      {parts.map((part, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] items-center gap-1">
          <Select aria-label={"التصنيف " + (i + 1)} value={part.categoryId} onChange={e => update(i, { categoryId: e.target.value })}>
            {categories.map(c => <option key={c.id} value={c.id} disabled={parts.some((p, j) => j !== i && p.categoryId === c.id)}>{c.name}</option>)}
          </Select>
          <Input aria-label={"مبلغ الجزء " + (i + 1)} className="tabular-nums" dir="ltr" inputMode="decimal" placeholder="0.00" maxLength={100}
            value={part.amount} onChange={e => update(i, { amount: e.target.value })} />
          {parts.length > 2 && <button type="button" className="tool-button" aria-label={"حذف الجزء " + (i + 1)}
            onClick={() => change(parts.filter((_, j) => i !== j))}><i className="ri-close-line" /></button>}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-primary-700">
        {next && <button type="button" onClick={() => change([...parts, { categoryId: next.id, amount: "" }])}>+ تصنيف آخر</button>}
        {cents >= parts.length && <button type="button" onClick={divide}>تقسيم بالتساوي</button>}
        {remaining > 0 && <button type="button" onClick={() => {
          const index = parts.findIndex(p => !p.amount);
          const target = index < 0 ? parts.length - 1 : index;
          update(target, { amount: String((Math.round((calculate(parts[target].amount) || 0) * 100) + remaining) / 100) });
        }}>إضافة المتبقي</button>}
      </div>
      <p aria-live="polite" className={remaining ? "text-xs tabular-nums text-expense" : "text-xs tabular-nums text-income"}>
        {remaining === 0 ? "المجموع مطابق" : (remaining < 0 ? "زيادة " : "المتبقي ") + formatMoney(Math.abs(remaining) / 100)}
      </p>
    </div>
  );
}

export function Receipts({ values, change, busy, setBusy, onScan }: {
  values: string[];
  change: (images: string[]) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onScan?: (source: string | File) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<number | null>(null);
  async function attach(files: File[]) {
    if (!files.length || busy) return;
    if (values.length + files.length > MAX_RECEIPTS) return setError("الحد الأقصى ٣ صور لكل معاملة.");
    setError("");
    setBusy(true);
    try {
      const images = [...values];
      for (const file of files) images.push(await compressReceipt(file));
      change(images);
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith("اختر") ? err.message : "تعذر تجهيز الصور. جرّب صورة أصغر أو بصيغة JPG.");
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="receipt-attach">
            <i className="ri-attachment-2" /> {busy ? "تجهيز الصور…" : "إرفاق إيصال"}
            <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" multiple
              disabled={busy || values.length >= MAX_RECEIPTS}
              onChange={e => { void attach(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          </label>
          {onScan && (
            <label className="receipt-attach">
              <i className="ri-scan-2-line" /> مسح فاتورة (OCR)
              <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={e => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void onScan(file);
                }} />
            </label>
          )}
        </div>
        <span className="text-xs text-foreground-500">{values.length} / {MAX_RECEIPTS} صور</span>
      </div>
      {error && <p role="alert" className="text-xs text-expense">{error}</p>}
      {values.length > 0 && <>
        <div className="flex gap-3">
          {values.map((src, i) => <div key={i} className="min-w-0">
            <button type="button" aria-expanded={preview === i} onClick={() => setPreview(preview === i ? null : i)}>
              <img className="h-20 w-20 rounded-lg object-cover" src={src} alt={"إيصال " + (i + 1)} />
            </button>
            <div className="flex justify-between gap-1.5 text-xs">
              {onScan && <button type="button" disabled={busy} className="text-primary-700" onClick={() => void onScan(src)}>قراءة</button>}
              <a href={src} download={"receipt-" + (i + 1) + ".jpg"}>تنزيل</a>
              <button type="button" disabled={busy} className="text-expense" onClick={() => {
                setError(""); setPreview(null); change(values.filter((_, j) => i !== j));
              }}>إزالة</button>
            </div>
          </div>)}
        </div>
        {preview !== null && <img className="w-full rounded-xl" src={values[preview]} alt="صورة الإيصال" />}
        <p className="text-[11px] leading-5 text-foreground-500">الصور مضغوطة وتُحفظ مع بياناتك، وقراءة الفواتير تتم محليًا ١٠٠٪ بدون رفع.</p>
      </>}
    </div>
  );
}
