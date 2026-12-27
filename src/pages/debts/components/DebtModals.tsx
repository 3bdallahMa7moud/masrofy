import { useEffect, useState } from "react";
import type { Debt } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { debtRemaining } from "@/lib/selectors";
import { formatMoney } from "@/lib/format";

function dateToIso(value: string): string {
  if (!value) return new Date().toISOString();
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function todayInput(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

interface DebtFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultDirection?: "lent" | "borrowed";
}

export function DebtFormModal({ open, onClose, defaultDirection = "lent" }: DebtFormModalProps) {
  const { accounts, balances, addDebt } = useFinance();
  const [direction, setDirection] = useState<"lent" | "borrowed">(defaultDirection);
  const [person, setPerson] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInput());
  const [dueDate, setDueDate] = useState("");
  const [affectBalance, setAffectBalance] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setDirection(defaultDirection);
    setPerson("");
    setAmount("");
    setDate(todayInput());
    setDueDate("");
    setAffectBalance(false);
    setAccountId(accounts[0]?.id || "");
    setNote("");
    setError("");
  }, [open, defaultDirection, accounts]);

  const handleSave = () => {
    const value = Number(amount);
    if (!person.trim()) {
      setError("اكتب اسم الشخص.");
      return;
    }
    if (!value || value <= 0) {
      setError("أدخل مبلغًا صحيحًا.");
      return;
    }
    if (affectBalance && !accountId) {
      setError("اختر الحساب الذي تمت منه الحركة.");
      return;
    }
    addDebt({
      direction,
      person,
      amount: value,
      date: dateToIso(date),
      dueDate: dueDate ? dateToIso(dueDate) : undefined,
      accountId: affectBalance ? accountId : undefined,
      affectBalance,
      note,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={direction === "lent" ? "تسجيل مبلغ أقرضته" : "تسجيل مبلغ اقترضته"}
      description="الديون لا تُحسب دخلًا أو مصروفًا، لكنها تؤثر على رصيد الحساب وعلى صافي أموالك."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon="ri-check-line" onClick={handleSave}>
            حفظ الدين
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-background-100 p-1">
          <button
            type="button"
            onClick={() => setDirection("lent")}
            className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              direction === "lent" ? "bg-income-soft text-income shadow-sm" : "text-foreground-600"
            }`}
          >
            <i className="ri-user-received-line me-1" aria-hidden="true" />
            لي عند شخص
          </button>
          <button
            type="button"
            onClick={() => setDirection("borrowed")}
            className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              direction === "borrowed" ? "bg-expense-soft text-expense shadow-sm" : "text-foreground-600"
            }`}
          >
            <i className="ri-user-shared-line me-1" aria-hidden="true" />
            عليّ لشخص
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="اسم الشخص">
            <Input value={person} onChange={(event) => setPerson(event.target.value)} placeholder="مثال: أحمد" maxLength={40} />
          </Field>
          <Field label="المبلغ (ج.م)">
            <Input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" />
          </Field>
          <Field label="تاريخ الحركة">
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="تاريخ الاستحقاق (اختياري)">
            <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
        </div>

        <div className="space-y-2 rounded-xl border border-background-200 bg-background-100/70 p-3">
          <p className="text-xs font-medium text-foreground-700">تأثير التسجيل على رصيد حسابك الآن</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setAffectBalance(false)}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-start text-xs transition-colors ${
                !affectBalance
                  ? "border-primary-500 bg-primary-50 font-semibold text-primary-800"
                  : "border-background-200 bg-background-50 text-foreground-600"
              }`}
            >
              <span className="block">دين سابق (يؤثر عند السداد فقط)</span>
              <span className="mt-0.5 block text-[10px] font-normal opacity-80">
                {direction === "borrowed"
                  ? "لا يُضاف لرصيدك الآن، ويُخصم فورًا عند السداد"
                  : "لا يُخصم من رصيدك الآن، ويُضاف فورًا عند الاسترداد"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setAffectBalance(true)}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-start text-xs transition-colors ${
                affectBalance
                  ? "border-primary-500 bg-primary-50 font-semibold text-primary-800"
                  : "border-background-200 bg-background-50 text-foreground-600"
              }`}
            >
              <span className="block">حركة جديدة الآن</span>
              <span className="mt-0.5 block text-[10px] font-normal opacity-80">
                {direction === "borrowed"
                  ? "يزيد رصيد حسابك الآن بالمبلغ المستلَف"
                  : "يخصم المبلغ من حسابك الآن"}
              </span>
            </button>
          </div>
        </div>

        {affectBalance ? (
          <Field
            label={direction === "lent" ? "الحساب الذي خرج منه المبلغ" : "الحساب الذي استلمت فيه المبلغ"}
            hint={accounts[0] ? `الرصيد: ${formatMoney(balances[accountId] || 0)}` : undefined}
          >
            <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        <Field label="ملاحظات (اختياري)">
          <Textarea value={note} onChange={(event) => setNote(event.target.value.slice(0, 150))} placeholder="سبب الدين أو أي تفاصيل" />
        </Field>

        {error ? <p className="rounded-xl bg-expense-soft px-3 py-2 text-xs font-medium text-expense">{error}</p> : null}
      </div>
    </Modal>
  );
}

interface DebtPaymentModalProps {
  open: boolean;
  onClose: () => void;
  debt: Debt | null;
}

export function DebtPaymentModal({ open, onClose, debt }: DebtPaymentModalProps) {
  const { accounts, payDebt, balances } = useFinance();
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [date, setDate] = useState(todayInput());
  const [countAsExpense, setCountAsExpense] = useState(true);
  const [error, setError] = useState("");

  const remaining = debt ? debtRemaining(debt) : 0;

  useEffect(() => {
    if (!open || !debt) return;
    setAmount(String(remaining));
    setAccountId(accounts[0]?.id || "");
    setDate(todayInput());
    setCountAsExpense(true);
    setError("");
  }, [open, debt, remaining, accounts]);

  if (!debt) return null;

  const handleSave = () => {
    const value = Number(amount);
    if (!value || value <= 0) {
      setError("أدخل مبلغًا صحيحًا.");
      return;
    }
    if (value > remaining + 0.001) {
      setError(`المبلغ أكبر من المتبقي (${formatMoney(remaining)}).`);
      return;
    }
    const ok = payDebt(debt.id, {
      amount: value,
      accountId,
      date: dateToIso(date),
      countAsExpense: debt.direction === "borrowed" ? countAsExpense : false,
    });
    if (!ok) {
      setError("تعذر تسجيل السداد، تأكد من البيانات وحاول مرة أخرى.");
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={debt.direction === "lent" ? `استلام سداد من ${debt.person}` : `سداد لـ ${debt.person}`}
      description={`المتبقي على هذا الدين: ${formatMoney(remaining)}. يمكنك سداد جزء أو المبلغ كاملًا.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon="ri-check-line" onClick={handleSave}>
            تسجيل السداد
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="مبلغ السداد (ج.م)">
          <Input type="number" min="0" max={remaining} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={debt.direction === "lent" ? "الحساب المستلم" : "الحساب المدفوع منه"} hint={formatMoney(balances[accountId] || 0)}>
            <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="تاريخ السداد">
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
        </div>
        {debt.direction === "borrowed" ? (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-background-200 bg-background-100/70 p-3 text-xs select-none">
            <input
              type="checkbox"
              checked={countAsExpense}
              onChange={(event) => setCountAsExpense(event.target.checked)}
              className="mt-0.5 h-4 w-4 cursor-pointer accent-primary-600"
            />
            <span>
              <span className="block font-semibold text-foreground-900">
                احتساب السداد ضمن مصروفات الشهر
              </span>
              <span className="mt-0.5 block text-[11px] text-foreground-500">
                يُخصم من رصيد الحساب ويظهر في مصروفات الشهر وصافي الدخل.
              </span>
            </span>
          </label>
        ) : null}
        <button
          type="button"
          onClick={() => setAmount(String(remaining))}
          className="w-full cursor-pointer rounded-lg bg-background-100 py-2 text-[11px] font-medium text-foreground-700 hover:bg-background-200"
        >
          سداد المبلغ المتبقي كاملًا ({formatMoney(remaining)})
        </button>
        {error ? <p className="rounded-xl bg-expense-soft px-3 py-2 text-xs font-medium text-expense">{error}</p> : null}
      </div>
    </Modal>
  );
}