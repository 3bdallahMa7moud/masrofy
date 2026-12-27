import { useState, type FormEvent } from "react";
import { useFinance } from "@/context/FinanceContext";
import Card, { CardHeader } from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Field";
import { COLOR_SWATCHES, ICON_CHOICES } from "@/data/defaults";
import { formatMoney } from "@/lib/format";

export default function QuickPresetsCard() {
  const { presets, accounts, categories, addPreset, deletePreset, triggerPreset } = useFinance();
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [manageMode, setManageMode] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "");
  const [icon, setIcon] = useState("ri-cup-line");
  const [color, setColor] = useState(COLOR_SWATCHES[0]);

  const openModal = () => {
    setTitle("");
    setKind("expense");
    setAmount("");
    setAccountId(accounts[0]?.id || "");
    setCategoryId(categories[0]?.id || "");
    setIcon("ri-cup-line");
    setColor(COLOR_SWATCHES[0]);
    setModalOpen(true);
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    const numAmount = Number(amount);
    if (!title.trim() || !numAmount || !accountId) return;
    addPreset({
      title,
      kind,
      amount: numAmount,
      accountId,
      categoryId: kind === "expense" ? categoryId : undefined,
      icon,
      color,
    });
    setModalOpen(false);
  };

  const handleTrigger = (id: string, presetTitle: string, presetAmount: number) => {
    if (manageMode) return;
    if (triggerPreset(id)) {
      setToast(`تم تسجيل «${presetTitle}» (${formatMoney(presetAmount)})`);
      window.setTimeout(() => setToast(""), 2600);
    }
  };

  return (
    <>
      <Card className="mb-4">
        <CardHeader
          title="الإضافة السريعة (قوالب جاهزة)"
          subtitle="سجّل مصاريفك اليومية المتكررة بضغطة واحدة"
          icon="ri-flashlight-line"
          action={
            <div className="flex items-center gap-1.5">
              {presets.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setManageMode((prev) => !prev)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    manageMode
                      ? "bg-expense-soft text-expense"
                      : "bg-background-100 text-foreground-600 hover:bg-background-200"
                  }`}
                >
                  {manageMode ? "إنهاء التعديل" : "تعديل"}
                </button>
              ) : null}
              <Button size="sm" icon="ri-add-line" onClick={openModal}>
                قالب جديد
              </Button>
            </div>
          }
        />

        {toast ? (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-income-soft px-3 py-2 text-xs font-medium text-income animate-fade-in">
            <i className="ri-checkbox-circle-line text-base" aria-hidden="true" />
            <span>{toast}</span>
          </div>
        ) : null}

        {presets.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <div key={preset.id} className="relative">
                <button
                  type="button"
                  onClick={() => handleTrigger(preset.id, preset.title, preset.amount)}
                  className={`group flex cursor-pointer items-center gap-2.5 rounded-xl border border-background-200 bg-background-50 px-3 py-2 text-start transition-all ${
                    manageMode
                      ? "opacity-80"
                      : "hover:border-primary-400 hover:bg-primary-50/40 active:scale-95"
                  }`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${preset.color}1f`, color: preset.color }}
                  >
                    <i className={`${preset.icon} text-base`} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground-950">{preset.title}</p>
                    <p
                      className={`text-[11px] font-medium tabular-nums ${
                        preset.kind === "income" ? "text-income" : "text-foreground-500"
                      }`}
                    >
                      {preset.kind === "income" ? "+" : "−"}
                      {formatMoney(preset.amount)}
                    </p>
                  </div>
                </button>
                {manageMode ? (
                  <button
                    type="button"
                    onClick={() => deletePreset(preset.id)}
                    aria-label={`حذف قالب ${preset.title}`}
                    className="absolute -end-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-expense text-[11px] text-white shadow-sm"
                  >
                    <i className="ri-close-line" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-background-300 bg-background-100/50 px-4 py-3 text-xs text-foreground-500">
            <span>أنشئ قوالب لمصاريفك المتكررة (مثل: قهوة، مواصلات، غداء) لتسجيلها بضغطة واحدة.</span>
            <button
              type="button"
              onClick={openModal}
              className="cursor-pointer font-semibold text-primary-700 hover:underline"
            >
              + إضافة أول قالب
            </button>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="إضافة قالب سريع"
        description="قالب مخصص لتسجيل معاملة متكررة بضغطة واحدة من لوحة التحكم."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" form="preset-form" icon="ri-check-line">
              حفظ القالب
            </Button>
          </>
        }
      >
        <form id="preset-form" onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-background-100 p-1">
            {(
              [
                { value: "expense", label: "مصروف" },
                { value: "income", label: "دخل" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setKind(option.value)}
                className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition-colors ${
                  kind === option.value
                    ? "bg-background-50 text-foreground-950 shadow-sm"
                    : "text-foreground-500"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="الاسم">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: قهوة، مواصلات"
                required
              />
            </Field>
            <Field label="المبلغ (ج.م)">
              <Input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="الحساب">
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </Select>
            </Field>
            {kind === "expense" ? (
              <Field label="التصنيف">
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </div>

          <Field label="الأيقونة">
            <div className="flex flex-wrap gap-1.5">
              {ICON_CHOICES.slice(0, 14).map((choice) => (
                <button
                  key={choice}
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
          </Field>

          <Field label="اللون">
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
          </Field>
        </form>
      </Modal>
    </>
  );
}
