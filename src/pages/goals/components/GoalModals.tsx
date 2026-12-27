import { useEffect, useState } from "react";
import type { Goal } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { COLOR_SWATCHES, ICON_CHOICES } from "@/data/defaults";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { formatMoney } from "@/lib/format";

interface GoalFormModalProps {
  open: boolean;
  onClose: () => void;
  goal?: Goal | null;
}

export function GoalFormModal({ open, onClose, goal }: GoalFormModalProps) {
  const { addGoal } = useFinance();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [icon, setIcon] = useState(ICON_CHOICES[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(goal?.name || "");
    setTarget(goal ? String(goal.target) : "");
    setColor(goal?.color || COLOR_SWATCHES[0]);
    setIcon(goal?.icon || ICON_CHOICES[0]);
    setNote(goal?.note || "");
    setError("");
  }, [open, goal]);

  const handleSave = () => {
    const value = Number(target);
    if (!name.trim()) {
      setError("اكتب اسم الهدف.");
      return;
    }
    if (!value || value <= 0) {
      setError("أدخل مبلغًا مطلوبًا أكبر من صفر.");
      return;
    }
    if (goal) {
      // التعديل يقتصر على البيانات الأساسية للحفاظ على المبالغ المدخرة
      setError("لا يمكن تعديل هدف قائم من هنا، أنشئ هدفًا جديدًا أو احذف القديم.");
      return;
    }
    addGoal({ name, target: value, color, icon, note });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="هدف ادخار جديد"
      description="حدد ما تدخر من أجله، ثم أضف المبالغ تدريجيًا. مبالغ الادخار لا تُحسب مصروفًا."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon="ri-flag-2-line" onClick={handleSave}>
            إنشاء الهدف
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="اسم الهدف">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="مثال: لابتوب جديد" maxLength={40} />
          </Field>
          <Field label="المبلغ المطلوب (ج.م)">
            <Input type="number" min="0" step="100" value={target} onChange={(event) => setTarget(event.target.value)} placeholder="0" />
          </Field>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-foreground-700">لون الهدف</span>
          <div className="flex flex-wrap gap-2">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`لون ${swatch}`}
                className={`h-8 w-8 cursor-pointer rounded-full transition-transform ${color === swatch ? "scale-110 ring-2 ring-offset-2 ring-offset-background-50" : ""}`}
                style={{ backgroundColor: swatch, boxShadow: color === swatch ? `0 0 0 2px ${swatch}` : undefined }}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-foreground-700">أيقونة الهدف</span>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
            {ICON_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => setIcon(choice)}
                aria-label={`أيقونة ${choice}`}
                className={`flex h-9 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                  icon === choice
                    ? "border-primary-500 bg-primary-50 text-primary-700"
                    : "border-background-200 bg-background-50 text-foreground-500 hover:border-background-300"
                }`}
              >
                <i className={`${choice} text-base`} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <Field label="ملاحظات (اختياري)">
          <Textarea value={note} onChange={(event) => setNote(event.target.value.slice(0, 120))} placeholder="لماذا هذا الهدف مهم لك؟" />
        </Field>

        {error ? <p className="rounded-xl bg-expense-soft px-3 py-2 text-xs font-medium text-expense">{error}</p> : null}
      </div>
    </Modal>
  );
}

interface GoalMoveModalProps {
  open: boolean;
  onClose: () => void;
  goal: Goal | null;
  mode: "deposit" | "withdraw";
}

export function GoalMoveModal({ open, onClose, goal, mode }: GoalMoveModalProps) {
  const { accounts, balances, depositToGoal, withdrawFromGoal } = useFinance();
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setAccountId(accounts[0]?.id || "");
    setError("");
  }, [open, accounts]);

  if (!goal) return null;

  const remaining = Math.max(goal.target - goal.saved, 0);
  const balance = balances[accountId] || 0;

  const handleSave = () => {
    const value = Number(amount);
    if (!value || value <= 0) {
      setError("أدخل مبلغًا صحيحًا.");
      return;
    }
    if (!accountId) {
      setError("اختر الحساب.");
      return;
    }
    if (mode === "withdraw" && value > goal.saved) {
      setError(`لا يمكن سحب أكثر من ${formatMoney(goal.saved)}.`);
      return;
    }
    const ok = mode === "deposit" ? depositToGoal(goal.id, value, accountId) : withdrawFromGoal(goal.id, value, accountId);
    if (!ok) {
      setError("تعذر تنفيذ العملية، تحقق من البيانات.");
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === "deposit" ? `إيداع في «${goal.name}»` : `سحب من «${goal.name}»`}
      description={
        mode === "deposit"
          ? `المتبقي للوصول إلى الهدف: ${formatMoney(remaining)}. المبلغ يُخصم من الحساب ولا يُحسب مصروفًا.`
          : `المدخر حاليًا في هذا الهدف: ${formatMoney(goal.saved)}.`
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={mode === "deposit" ? "ri-add-line" : "ri-arrow-down-line"} onClick={handleSave}>
            {mode === "deposit" ? "تأكيد الإيداع" : "تأكيد السحب"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="المبلغ (ج.م)">
          <Input
            type="number"
            min="0"
            step="10"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0"
          />
        </Field>
        <Field
          label={mode === "deposit" ? "من حساب" : "إلى حساب"}
          hint={accountId ? `الرصيد المتاح: ${formatMoney(balance)}` : undefined}
        >
          <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </Select>
        </Field>
        {mode === "deposit" && remaining > 0 ? (
          <button
            type="button"
            onClick={() => setAmount(String(remaining))}
            className="w-full cursor-pointer rounded-lg bg-background-100 py-2 text-[11px] font-medium text-foreground-700 hover:bg-background-200"
          >
            إكمال المتبقي ({formatMoney(remaining)})
          </button>
        ) : null}
        {mode === "deposit" && Number(amount) > balance ? (
          <p className="rounded-xl bg-warning-soft px-3 py-2 text-[11px] text-warning">
            المبلغ أكبر من رصيد الحساب الحالي، قد يصبح الرصيد سالبًا.
          </p>
        ) : null}
        {error ? <p className="rounded-xl bg-expense-soft px-3 py-2 text-xs font-medium text-expense">{error}</p> : null}
      </div>
    </Modal>
  );
}

interface GoalDeleteModalProps {
  open: boolean;
  onClose: () => void;
  goal: Goal | null;
}

export function GoalDeleteModal({ open, onClose, goal }: GoalDeleteModalProps) {
  const { accounts, deleteGoal } = useFinance();
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");

  useEffect(() => {
    if (open) setAccountId(accounts[0]?.id || "");
  }, [open, accounts]);

  if (!goal) return null;
  const hasMoney = goal.saved > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`حذف هدف «${goal.name}»`}
      description="سيتم حذف الهدف نهائيًا. المبالغ المدخرة فيه تُعاد إلى الحساب الذي تختاره."
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            variant="danger"
            icon="ri-delete-bin-line"
            onClick={() => {
              deleteGoal(goal.id, hasMoney ? accountId : undefined);
              onClose();
            }}
          >
            حذف الهدف
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {hasMoney ? (
          <Field label="إعادة المدخرات إلى" hint={formatMoney(goal.saved)}>
            <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className="rounded-xl bg-background-100 p-3 text-xs text-foreground-600">لم يتم ادخار أي مبلغ في هذا الهدف بعد.</p>
        )}
      </div>
    </Modal>
  );
}