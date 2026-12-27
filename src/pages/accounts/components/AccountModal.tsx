import { useEffect, useState } from "react";
import type { Account, AccountType } from "@/types";
import { ACCOUNT_TYPES, COLOR_SWATCHES, ICON_CHOICES } from "@/data/defaults";
import { useFinance } from "@/context/FinanceContext";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  account?: Account | null;
}

export default function AccountModal({ open, onClose, account }: AccountModalProps) {
  const { addAccount, updateAccount } = useFinance();
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("cash");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [icon, setIcon] = useState(ICON_CHOICES[0]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (account) {
      setName(account.name);
      setType(account.type);
      setOpeningBalance(String(account.openingBalance));
      setColor(account.color);
      setIcon(account.icon);
    } else {
      setName("");
      setType("cash");
      setOpeningBalance("0");
      setColor(COLOR_SWATCHES[0]);
      setIcon(ICON_CHOICES[0]);
    }
    setError("");
  }, [open, account]);

  const handleTypeChange = (value: AccountType) => {
    setType(value);
    const preset = ACCOUNT_TYPES.find((item) => item.value === value);
    if (preset) {
      setIcon(preset.icon);
      setColor(preset.color);
    }
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError("اكتب اسمًا للحساب.");
      return;
    }
    const balance = Number(openingBalance) || 0;
    const payload = { name: name.trim(), type, openingBalance: balance, color, icon };
    if (account) updateAccount(account.id, payload);
    else addAccount(payload);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? "تعديل الحساب" : "إضافة حساب جديد"}
      description="يمكنك إضافة كاش أو إنستا باي أو محافظ إلكترونية أو حساب بنكي أو أي حساب مخصص."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon="ri-check-line" onClick={handleSave}>
            {account ? "حفظ التعديلات" : "إضافة الحساب"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="اسم الحساب">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="مثال: محفظة فودافون كاش" maxLength={40} />
          </Field>
          <Field label="نوع الحساب">
            <Select value={type} onChange={(event) => handleTypeChange(event.target.value as AccountType)}>
              {ACCOUNT_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="الرصيد الافتتاحي" hint="المبلغ الموجود حاليًا في هذا الحساب">
          <Input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={openingBalance}
            onChange={(event) => setOpeningBalance(event.target.value)}
          />
        </Field>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-foreground-700">اللون</span>
          <div className="flex flex-wrap gap-2">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`اختيار اللون ${swatch}`}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform ${
                  color === swatch ? "ring-2 ring-offset-2 ring-offset-background-50 scale-105" : ""
                }`}
                style={{ backgroundColor: swatch, boxShadow: color === swatch ? `0 0 0 2px ${swatch}` : undefined }}
              >
                {color === swatch ? <i className="ri-check-line text-sm text-white" aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-foreground-700">الأيقونة</span>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
            {ICON_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => setIcon(choice)}
                aria-label={`اختيار أيقونة ${choice}`}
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

        <div className="flex items-center gap-3 rounded-xl border border-background-200 bg-background-100 p-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${color}1f`, color }}
          >
            <i className={`${icon} text-lg`} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground-950">{name || "اسم الحساب"}</p>
            <p className="text-[11px] text-foreground-500">
              {ACCOUNT_TYPES.find((item) => item.value === type)?.label} · رصيد افتتاحي {Number(openingBalance) || 0}
            </p>
          </div>
        </div>

        {error ? <p className="rounded-xl bg-expense-soft px-3 py-2 text-xs font-medium text-expense">{error}</p> : null}
      </div>
    </Modal>
  );
}