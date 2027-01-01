import { useEffect, useMemo, useState } from "react";
import { AmountField, SplitFields, Receipts, type PartDraft } from "./TransactionExtras";
import { getReceiptBlob } from "@/lib/receiptStore";
import { parseReceiptText, scanReceiptImage } from "@/lib/receiptOcr";
import { compressReceipt, MAX_RECEIPTS } from "@/lib/receipts";
import { calculate, suggestCategory, validSplits } from "@/lib/transactionTools";
import { COLOR_SWATCHES, ICON_CHOICES, isWallet } from "@/data/defaults";
import type { QuickPreset, Transaction } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { formatMoney, fromDateTimeInput, nowDateTimeInput, toDateTimeInput } from "@/lib/format";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";

type QuickKind = "expense" | "income" | "transfer";

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  defaultKind?: QuickKind;
  transaction?: Transaction | null;
  defaultAccountId?: string;
  preset?: QuickPreset | null;
}

function drafts(source?: Transaction | QuickPreset | null) {
  return source?.splits?.map(p => ({ categoryId: p.categoryId, amount: String(p.amount) })) ?? [];
}

const KIND_TABS: { value: QuickKind; label: string; icon: string }[] = [
  { value: "expense", label: "مصروف", icon: "ri-arrow-up-line" },
  { value: "income", label: "دخل", icon: "ri-arrow-down-line" },
  { value: "transfer", label: "تحويل", icon: "ri-arrow-left-right-line" },
];

export default function TransactionModal({
  open,
  onClose,
  defaultKind = "expense",
  transaction,
  defaultAccountId,
  preset,
}: TransactionModalProps) {
  const { accounts, balances, categories, transactions, presets, addTransaction, updateTransaction, addPreset, updatePreset } = useFinance();
  const template = preset !== undefined;
  const source = transaction ?? preset;
  const [kind, setKind] = useState<QuickKind>(source ? source.kind === "income" || source.kind === "transfer" ? source.kind : "expense" : defaultKind);
  const [amount, setAmount] = useState(source ? String(source.amount) : "");
  const [title, setTitle] = useState(source?.title ?? "");
  const [manual, setCategoryId] = useState(source?.categoryId);
  const [accountId, setAccountId] = useState(source?.accountId ?? defaultAccountId ?? accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(source?.toAccountId ?? accounts.find(a => a.id !== accountId)?.id ?? "");
  const [dateValue, setDateValue] = useState(() => transaction ? toDateTimeInput(transaction.date) : nowDateTimeInput());
  const [note, setNote] = useState(source?.note ?? "");
  const [error, setError] = useState("");
  const [parts, setParts] = useState<PartDraft[]>(() => drafts(source));
  const [split, setSplit] = useState(!!source?.splits);
  const [receipts, setReceipts] = useState(transaction?.receipts ?? []);
  const [detachedIds, setDetachedIds] = useState<string[]>(transaction?.receiptIds ?? []);
  const [detachedPreviews, setDetachedPreviews] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<{ pct: number; text: string } | null>(null);
  const [ocrNotice, setOcrNotice] = useState("");

  useEffect(() => {
    if (!detachedIds.length) return;
    let alive = true;
    void Promise.all(detachedIds.map(async (id) => [id, await getReceiptBlob(id)] as const)).then((entries) => {
      if (!alive) return;
      const map: Record<string, string> = {};
      for (const [id, url] of entries) if (url) map[id] = url;
      setDetachedPreviews(map);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [detachedIds]);
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [icon, setIcon] = useState(preset?.icon ?? ICON_CHOICES[0]);
  const [color, setColor] = useState(preset?.color ?? COLOR_SWATCHES[0]);
  const suggested = useMemo(() => !manual && kind === "expense" && !split
    ? suggestCategory(title, categories, transactions) : undefined, [manual, kind, split, title, categories, transactions]);
  const categoryId = manual ?? suggested ?? categories[0]?.id;
  const parsed = source && amount === String(source.amount) ? source.amount : calculate(amount);

  const selected = accounts.find(a => a.id === accountId);
  const wallet = isWallet(selected?.type);
  const walletBalance = balances[accountId] ?? 0;
  const nextBalance = parsed && parsed > 0
    ? walletBalance + (kind === "income" ? parsed : -parsed)
    : undefined;

  function applyPreset(item: QuickPreset) {
    setKind(item.kind);
    setTitle(item.title);
    setAmount(String(item.amount));
    const from = defaultAccountId && isWallet(accounts.find(a => a.id === defaultAccountId)?.type)
      ? accountId : item.accountId;
    setAccountId(from);
    const target = item.toAccountId ?? accounts.find(a => a.id !== from)?.id;
    setToAccountId(target === from ? "" : target ?? "");
    setCategoryId(item.categoryId);
    setNote(item.note ?? "");
    setSplit(!!item.splits);
    setParts(drafts(item));
    setError("");
  }

  function toggleSplit() {
    if (!split && !parts.length) {
      const first = categories.find(c => c.id === categoryId) ?? categories[0];
      const second = categories.find(c => c.id !== first?.id);
      if (!first || !second) return;
      setParts([{ categoryId: first.id, amount: "" }, { categoryId: second.id, amount: "" }]);
    }
    setSplit(!split);
    setError("");
  }

  async function handleOcrScan(source: string | File) {
    if (busy) return;
    setError("");
    setOcrNotice("");
    setBusy(true);
    setOcrStatus({ pct: 5, text: "جارٍ قراءة الفاتورة محلياً…" });
    try {
      let imageForAttach = typeof source === "string" ? null : await compressReceipt(source).catch(() => null);
      const rawText = await scanReceiptImage(source, (pct, text) => setOcrStatus({ pct, text }));
      const parsed = parseReceiptText(rawText, categories, transactions);
      if (parsed.amount) setAmount(String(parsed.amount));
      if (!title.trim() && parsed.title) setTitle(parsed.title);
      if (parsed.dateYmd) setDateValue(`${parsed.dateYmd}T12:00`);
      if (kind === "expense") {
        if (parsed.splits && parsed.splits.length >= 2) {
          setSplit(true);
          setParts(parsed.splits.map((p) => ({ categoryId: p.categoryId, amount: String(p.amount) })));
        } else if (parsed.categoryId) {
          setCategoryId(parsed.categoryId);
        }
      }
      if (imageForAttach && receipts.length < MAX_RECEIPTS) {
        setReceipts((prev) => (prev.length < MAX_RECEIPTS ? [...prev, imageForAttach!] : prev));
        imageForAttach = null;
      }
      setOcrNotice(
        parsed.amount
          ? `تمت القراءة محلياً: ${formatMoney(parsed.amount)}${parsed.splits ? ` · مقسّم تلقائياً إلى ${parsed.splits.length} تصنيفات` : ""}. راجع الحقول قبل الحفظ.`
          : "تمت قراءة النص لكن لم نجد مبلغاً واضحاً — أدخل المبلغ يدوياً.",
      );
    } catch {
      setError("تعذر قراءة الفاتورة محلياً. جرّب صورة أوضح أو أضف المبلغ يدوياً.");
    } finally {
      setOcrStatus(null);
      setBusy(false);
    }
  }

  const handleSubmit = () => {
    if (busy) return;
    if ((transaction && !transactions.includes(transaction)) || (preset && !presets.includes(preset)))
      return setError("تغيرت البيانات أثناء التعديل. افتح النافذة من جديد لمراجعة آخر نسخة.");
    if (!parsed || parsed <= 0) return setError("أدخل مبلغًا صحيحًا أكبر من صفر.");
    if (!dateValue || !Number.isFinite(Date.parse(dateValue))) return setError("اختر تاريخًا صحيحًا للمعاملة.");
    if (!accountId) return setError("اختر الحساب المالي أولًا.");
    if (kind === "transfer" && (!toAccountId || toAccountId === accountId)) return setError("اختر حسابًا مختلفًا للتحويل إليه.");
    if (template && !title.trim()) return setError("اكتب اسم القالب.");
    if (kind === "expense" && !title.trim()) return setError("اكتب اسم المصروف.");
    const splits = kind === "expense" && split ? parts.map(p => ({ categoryId: p.categoryId, amount: calculate(p.amount) ?? 0 })) : undefined;
    if (splits && !validSplits(splits, parsed, new Set(categories.map(c => c.id))))
      return setError("اختر تصنيفات مختلفة بمبالغ موجبة مجموعها يساوي مبلغ المصروف.");
    if (kind === "expense" && !split && categoryId && !categories.some(c => c.id === categoryId))
      return setError("اختر تصنيفًا متاحًا.");
    const details = {
      kind, amount: parsed, accountId, splits, note,
      title: title.trim() || (kind === "income" ? "دخل" : "تحويل بين الحسابات"),
      toAccountId: kind === "transfer" ? toAccountId : undefined,
      categoryId: kind === "expense" && !split ? categoryId : undefined,
    };
    const presetInput = { ...details, icon, color };
    if (template) {
      const saved = preset ? updatePreset(preset.id, presetInput) : addPreset(presetInput);
      if (!saved) return setError("تعذر حفظ القالب. راجع الحسابات والبيانات.");
    } else {
      const payload = {
        ...details,
        receipts: receipts.length ? receipts : undefined,
        receiptIds: detachedIds.length ? detachedIds : undefined,
        date: transaction && dateValue === toDateTimeInput(transaction.date) ? transaction.date : fromDateTimeInput(dateValue),
      };
      const saved = transaction ? updateTransaction(transaction.id, payload) : addTransaction(payload);
      if (!saved) return setError("تعذر حفظ المعاملة. راجع الحسابات والبيانات.");
      if (saveTemplate) addPreset(presetInput);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={template ? preset ? "تعديل القالب" : "قالب جديد" : transaction ? "تعديل المعاملة" : "إضافة معاملة جديدة"}
      description={
        template ? "سجّل المعاملة بتاريخ اليوم بضغطة واحدة من لوحة التحكم." : transaction ? "سيتم تحديث الأرصدة والإحصائيات تلقائيًا بعد الحفظ." : "سجّل مصروفًا أو دخلًا أو تحويلًا في ثوانٍ."
      }
      footer={
        <>
          {error && <p role="alert" className="basis-full rounded-xl bg-expense-soft p-2 text-xs text-expense">{error}</p>}
          <Button variant="outline" onClick={onClose} className="sm:w-auto">
            إلغاء
          </Button>
          <Button icon="ri-check-line" disabled={busy} onClick={handleSubmit} className="sm:w-auto">
            {template ? "حفظ القالب" : transaction ? "حفظ التعديلات" : "حفظ المعاملة"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!template && !transaction && presets.length > 0 && (
          <div className="preset-strip">
            <span>تعبئة من قالب</span>
            {presets.map(item => <button key={item.id} type="button" onClick={() => applyPreset(item)}>
              <i className={item.icon} style={{ color: item.color }} /> {item.title} <bdi className="tabular-nums">{formatMoney(item.amount)}</bdi>
            </button>)}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-background-100 p-1">
          {KIND_TABS.map((tab) => {
            const active = kind === tab.value;
            const tone =
              tab.value === "income"
                ? "bg-income-soft text-income"
                : tab.value === "expense"
                  ? "bg-expense-soft text-expense"
                  : "bg-secondary-200 text-secondary-900";
            return (
              <button
                key={tab.value}
                aria-pressed={active}
                type="button"
                onClick={() => { setKind(tab.value); setError(""); }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors ${
                  active ? `${tone} shadow-sm` : "text-foreground-600 hover:text-foreground-900"
                }`}
              >
                <i className={`${tab.icon} text-sm`} aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <AmountField value={amount} change={setAmount} />

        <Field label={kind === "expense" ? "اسم المصروف" : kind === "income" ? "مصدر الدخل" : "بيان التحويل"}>
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={
              kind === "expense"
                ? "مثال: غداء، بنزين، اشتراك إنترنت"
                : kind === "income"
                  ? "مثال: الراتب، عمل حر"
                  : "مثال: تحويل للبنك"
            }
            maxLength={80}
          />
        </Field>

        {kind === "expense" && <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
          <span>التصنيف {suggested && <span className="text-primary-700">· اقتراح تلقائي حسب الاسم</span>}</span>
          {categories.length >= 2 && <button type="button" aria-pressed={split} className="rounded-lg bg-primary-50 px-3 py-2 text-primary-700" onClick={toggleSplit}>
            <i className="ri-pie-chart-line" /> {split ? "تصنيف واحد" : "تقسيم المصروف"}
          </button>}
        </div>}
        {kind === "expense" && split && <SplitFields parts={parts} change={setParts} categories={categories} total={parsed ?? 0} />}
        {kind === "expense" && !split ? (
          <div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {categories.map((category) => {
                const active = category.id === categoryId;
                return (
                  <button
                    key={category.id}
                    aria-pressed={active}
                    title={category.name}
                    type="button"
                    onClick={() => setCategoryId(category.id)}
                    className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-1.5 py-2 text-[11px] transition-colors ${
                      active
                        ? "border-primary-400 bg-primary-50 font-medium text-primary-800"
                        : "border-background-200 bg-background-50 text-foreground-600 hover:border-background-300"
                    }`}
                    style={active ? { borderColor: category.color, backgroundColor: `${category.color}1a` } : undefined}
                  >
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full"
                      style={{ backgroundColor: `${category.color}22`, color: category.color }}
                    >
                      <i className={`${category.icon} text-sm`} aria-hidden="true" />
                    </span>
                    <span className="line-clamp-1 text-center">{category.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label={kind === "transfer" ? "من حساب" : kind === "income" ? "الحساب المستلم" : "الحساب المدفوع منه"}
          >
            <Select value={accountId} onChange={event => {
              const next = event.target.value;
              if (next === toAccountId) setToAccountId(accountId);
              setAccountId(next);
            }}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </Field>
          {kind === "transfer" ? (
            <Field label="إلى حساب">
              <Select value={toAccountId} onChange={(event) => setToAccountId(event.target.value)}>
                <option value="" disabled>اختر حسابًا آخر</option>
                {accounts.filter(account => account.id !== accountId).map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : template ? null : (
            <Field label="التاريخ والوقت">
              <Input type="datetime-local" value={dateValue} onChange={(event) => setDateValue(event.target.value)} />
            </Field>
          )}
        </div>

        {!template && !transaction && wallet && (
          <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-background-100 px-3 py-2 text-xs">
            <span>رصيد {selected?.name} <bdi className="tabular-nums">{formatMoney(walletBalance)}</bdi></span>
            {nextBalance !== undefined && (
              <span className={nextBalance < -0.004 ? "text-expense" : "text-primary-700"}>
                بعد {kind === "income" ? "الإضافة" : kind === "transfer" ? "التحويل" : "الدفع"} <bdi className="tabular-nums">{formatMoney(Math.round(nextBalance * 100) / 100)}</bdi>
              </span>
            )}
          </div>
        )}
        {!template && kind === "transfer" && accounts.length < 2 && (
          <p className="text-xs text-expense">أضف حسابًا آخر لاستقبال التحويل.</p>
        )}
        {!template && kind === "transfer" ? (
          <Field label="التاريخ والوقت">
            <Input type="datetime-local" value={dateValue} onChange={(event) => setDateValue(event.target.value)} />
          </Field>
        ) : null}

        <Field label="ملاحظات (اختياري)" hint={`${note.length}/200`}>
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 200))}
            placeholder="تفاصيل إضافية عن المعاملة"
          />
        </Field>

        {!template && kind === "expense" ? (
          <p className="rounded-xl bg-background-100 px-3 py-2.5 text-[11px] leading-5 text-foreground-500">
            <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
            سيُخصم هذا المبلغ من الحساب المحدد ويُحسب ضمن مصروفات الشهر. التحويلات بين الحسابات لا تُحسب كمصروف.
          </p>
        ) : null}

        {!template && <>
          <Receipts values={receipts} change={setReceipts} busy={busy} setBusy={setBusy} onScan={handleOcrScan} />
          {ocrStatus && (
            <div className="rounded-xl border border-primary-300/60 bg-primary-50/70 p-2.5 text-xs text-primary-800">
              <div className="flex items-center justify-between gap-2">
                <span><i className="ri-scan-2-line me-1 align-middle" aria-hidden="true" />{ocrStatus.text}</span>
                <strong className="tabular-nums">{ocrStatus.pct}%</strong>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-background-200">
                <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${ocrStatus.pct}%` }} />
              </div>
            </div>
          )}
          {ocrNotice && <p className="rounded-xl bg-income-soft px-3 py-2 text-xs text-income">{ocrNotice}</p>}
          {detachedIds.length > 0 && (
            <div className="space-y-2 rounded-xl border border-background-200 bg-background-100/60 p-2.5">
              <p className="text-[11px] font-medium text-foreground-600">إيصالات مفصولة في مخزن الجهاز ({detachedIds.length})</p>
              <div className="flex flex-wrap gap-2">
                {detachedIds.map((id, i) => (
                  <div key={id} className="min-w-0">
                    {detachedPreviews[id] ? (
                      <img src={detachedPreviews[id]} alt={`إيصال مفصول ${i + 1}`} className="h-16 w-16 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-background-200 text-xs text-foreground-500">…</div>
                    )}
                    <div className="mt-1 flex justify-between gap-2 text-[11px]">
                      {detachedPreviews[id] && <a href={detachedPreviews[id]} download={`receipt-${i + 1}.jpg`}>تنزيل</a>}
                      <button type="button" className="text-expense" onClick={() => setDetachedIds((prev) => prev.filter((x) => x !== id))}>إزالة</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={saveTemplate} onChange={e => setSaveTemplate(e.target.checked)} />
            حفظ كقالب سريع بدون الإيصالات والتاريخ
          </label>
        </>}
        {(template || saveTemplate) && <>
          <fieldset><legend className="mb-2 text-xs">الأيقونة</legend>
            <div className="flex flex-wrap gap-1.5">
              {ICON_CHOICES.map((choice) => (
                <button
                  key={choice} aria-label={choice} aria-pressed={icon === choice}
                  type="button"
                  onClick={() => setIcon(choice)}
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                    icon === choice
                      ? "border-primary-500 bg-primary-50 text-primary-700"
                      : "border-background-200 bg-background-50 text-foreground-600"
                  }`}
                >
                  <i className={`${choice} text-base`} aria-hidden="true" />
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset><legend className="mb-2 text-xs">اللون</legend>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={swatch}
                  className={`h-7 w-7 cursor-pointer rounded-full transition-transform ${
                    color === swatch ? "scale-110 ring-2 ring-primary-500 ring-offset-2 ring-offset-background-50" : ""
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </fieldset>
        </>}
      </div>
    </Modal>
  );
}