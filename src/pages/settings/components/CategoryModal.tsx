import { useEffect, useState } from "react";
import type { Category } from "@/types";
import { COLOR_SWATCHES, ICON_CHOICES } from "@/data/defaults";
import { useFinance } from "@/context/FinanceContext";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";

interface CategoryModalProps {
  open: boolean;
  onClose: () => void;
  category?: Category | null;
}

export default function CategoryModal({ open, onClose, category }: CategoryModalProps) {
  const { addCategory, updateCategory } = useFinance();
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [icon, setIcon] = useState(ICON_CHOICES[6]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(category?.name || "");
    setColor(category?.color || COLOR_SWATCHES[0]);
    setIcon(category?.icon || ICON_CHOICES[6]);
    setError("");
  }, [open, category]);

  const handleSave = () => {
    if (!name.trim()) {
      setError("اكتب اسم التصنيف.");
      return;
    }
    if (category) updateCategory(category.id, { name, color, icon });
    else addCategory({ name, color, icon });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={category ? "تعديل التصنيف" : "إضافة تصنيف"}
      description="يمكنك تخصيص اسم التصنيف ولونه وأيقونته لتسهيل التعرف عليه."
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon="ri-check-line" onClick={handleSave}>
            {category ? "حفظ" : "إضافة"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="اسم التصنيف">
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="مثال: القهوة" maxLength={30} />
        </Field>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-foreground-700">اللون</span>
          <div className="flex flex-wrap gap-2">
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`لون ${swatch}`}
                className={`h-8 w-8 cursor-pointer rounded-full transition-transform ${color === swatch ? "scale-110" : ""}`}
                style={{ backgroundColor: swatch, boxShadow: color === swatch ? `0 0 0 2px ${swatch}, 0 0 0 4px transparent` : undefined }}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-foreground-700">الأيقونة</span>
          <div className="grid grid-cols-6 gap-2">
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

        <div className="flex items-center gap-2.5 rounded-xl border border-background-200 bg-background-100 p-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: `${color}1f`, color }}>
            <i className={`${icon} text-base`} aria-hidden="true" />
          </span>
          <span className="text-sm font-medium text-foreground-900">{name || "معاينة التصنيف"}</span>
        </div>

        {error ? <p className="rounded-xl bg-expense-soft px-3 py-2 text-xs font-medium text-expense">{error}</p> : null}
      </div>
    </Modal>
  );
}