import { useState } from "react";
import type { QuickPreset } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import Card, { CardHeader } from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import TransactionModal from "@/components/transaction/TransactionModal";
import { formatMoney } from "@/lib/format";

export default function QuickPresetsCard() {
  const { presets, accounts, deletePreset, triggerPreset } = useFinance();
  const [editor, setEditor] = useState<QuickPreset | null | undefined>();
  const [manageMode, setManageMode] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <>
      <Card className="presets-panel">
        <CardHeader
          title="قوالب الإضافة السريعة"
          subtitle={manageMode ? "اختر القالب لتعديله" : presets.length ? "اضغط على القالب لتسجيل المعاملة" : undefined}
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
              <Button size="sm" icon="ri-add-line" onClick={() => setEditor(null)}>
                قالب جديد
              </Button>
            </div>
          }
        />

        {failed && <p role="alert" className="text-xs text-expense">راجع حسابات القالب قبل التسجيل.</p>}

        {presets.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <div key={preset.id} className="relative max-w-full">
                <button
                  type="button"
                  onClick={() => manageMode ? setEditor(preset) : setFailed(!triggerPreset(preset.id))}
                  className={`group flex max-w-full cursor-pointer items-center gap-2.5 rounded-xl border border-background-200 bg-background-50 px-3 py-2 text-start transition-all ${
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
                      {preset.kind === "transfer" ? "⇄ " : preset.kind === "income" ? "+" : "−"}
                      {formatMoney(preset.amount)} · {accounts.find(a => a.id === preset.accountId)?.name}
                      {preset.toAccountId && " ← " + accounts.find(a => a.id === preset.toAccountId)?.name}
                    </p>
                  </div>
                </button>
                {manageMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("حذف قالب «" + preset.title + "»؟")) {
                        deletePreset(preset.id);
                        if (presets.length === 1) setManageMode(false);
                      }
                    }}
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
          <p className="text-sm text-foreground-500">احفظ مبلغ القهوة أو المواصلات في قالب لتسجيله لاحقًا بضغطة واحدة.</p>
        )}
      </Card>

      {editor !== undefined && <TransactionModal open onClose={() => setEditor(undefined)} preset={editor} />}
    </>
  );
}
