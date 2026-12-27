import { useEffect, useState } from "react";
import type { Transaction } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { fromDateTimeInput, nowDateTimeInput, toDateTimeInput } from "@/lib/format";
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
}: TransactionModalProps) {
  const { accounts, categories, addTransaction, updateTransaction } = useFinance();
  const [kind, setKind] = useState<QuickKind>(defaultKind);
  const [amount, setAmount] = useState("");
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "other");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id || "");
  const [dateValue, setDateValue] = useState(nowDateTimeInput());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (transaction) {
      const txKind: QuickKind =
        transaction.kind === "income" ? "income" : transaction.kind === "transfer" ? "transfer" : "expense";
      setKind(txKind);
      setAmount(String(transaction.amount));
      setTitle(transaction.title);
      setCategoryId(transaction.categoryId || categories[0]?.id || "other");
      setAccountId(transaction.accountId);
      setToAccountId(transaction.toAccountId || accounts.find((a) => a.id !== transaction.accountId)?.id || "");
      setDateValue(toDateTimeInput(transaction.date));
      setNote(transaction.note || "");
    } else {
      setKind(defaultKind);
      setAmount("");
      setTitle("");
      setCategoryId(categories[0]?.id || "other");
      setAccountId(defaultAccountId || accounts[0]?.id || "");
      setToAccountId(accounts.find((account) => account.id !== (defaultAccountId || accounts[0]?.id))?.id || "");
      setDateValue(nowDateTimeInput());
      setNote("");
    }
    setError("");
  }, [open, transaction, defaultKind, defaultAccountId, categories, accounts]);

  const handleSubmit = () => {
    const parsed = Number(amount.replace(/,/g, ""));
    if (!parsed || parsed <= 0) {
      setError("أدخل مبلغًا صحيحًا أكبر من صفر.");
      return;
    }
    if (!accountId) {
      setError("اختر الحساب المالي أولًا.");
      return;
    }
    if (kind === "transfer" && (!toAccountId || toAccountId === accountId)) {
      setError("اختر حسابًا مختلفًا للتحويل إليه.");
      return;
    }
    if (kind === "expense" && !title.trim()) {
      setError("اكتب اسم المصروف.");
      return;
    }
    const payload = {
      kind,
      amount: parsed,
      title: title.trim() || (kind === "income" ? "دخل" : kind === "transfer" ? "تحويل بين الحسابات" : "مصروف"),
      date: fromDateTimeInput(dateValue),
      accountId,
      toAccountId: kind === "transfer" ? toAccountId : undefined,
      categoryId: kind === "expense" ? categoryId : undefined,
      note,
    };
    if (transaction) updateTransaction(transaction.id, payload);
    else addTransaction(payload);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={transaction ? "تعديل المعاملة" : "إضافة معاملة جديدة"}
      description={
        transaction ? "سيتم تحديث الأرصدة والإحصائيات تلقائيًا بعد الحفظ." : "سجّل مصروفًا أو دخلًا أو تحويلًا في ثوانٍ."
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} className="sm:w-auto">
            إلغاء
          </Button>
          <Button icon="ri-check-line" onClick={handleSubmit} className="sm:w-auto">
            {transaction ? "حفظ التعديلات" : "حفظ المعاملة"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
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
                type="button"
                onClick={() => setKind(tab.value)}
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

        <div className="rounded-2xl border border-background-200 bg-background-100/60 p-3">
          <label htmlFor="tx-amount" className="mb-1 block text-center text-xs text-foreground-500">
            المبلغ بالجنيه المصري
          </label>
          <div className="flex items-center justify-center gap-2">
            <input
              id="tx-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0"
              className="w-full max-w-[220px] border-0 bg-transparent text-center font-heading text-3xl font-semibold tabular-nums text-foreground-950 placeholder:text-foreground-300 focus:outline-none"
            />
            <span className="text-sm font-medium text-foreground-400">ج.م</span>
          </div>
        </div>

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

        {kind === "expense" ? (
          <div>
            <span className="mb-1.5 block text-xs font-medium text-foreground-700">التصنيف</span>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {categories.map((category) => {
                const active = category.id === categoryId;
                return (
                  <button
                    key={category.id}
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
            <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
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
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="التاريخ والوقت">
              <Input type="datetime-local" value={dateValue} onChange={(event) => setDateValue(event.target.value)} />
            </Field>
          )}
        </div>

        {kind === "transfer" ? (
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

        {kind === "expense" ? (
          <p className="rounded-xl bg-background-100 px-3 py-2.5 text-[11px] leading-5 text-foreground-500">
            <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
            سيُخصم هذا المبلغ من الحساب المحدد ويُحسب ضمن مصروفات الشهر. التحويلات بين الحسابات لا تُحسب كمصروف.
          </p>
        ) : null}

        {error ? <p className="rounded-xl bg-expense-soft px-3 py-2 text-xs font-medium text-expense">{error}</p> : null}
      </div>
    </Modal>
  );
}