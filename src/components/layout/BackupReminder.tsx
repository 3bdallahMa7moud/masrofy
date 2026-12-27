import { useMemo, useState } from "react";
import { useFinance } from "@/context/FinanceContext";
import { downloadFile } from "@/lib/csv";

const REMINDER_DAYS = 7;
const MIN_TRANSACTIONS = 5;
const DISMISS_KEY = "masrofy-backup-banner-dismissed";

export default function BackupReminder() {
  const { data, transactions, exportBackup } = useFinance();
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(DISMISS_KEY) === "1",
  );
  const [justBackedUp, setJustBackedUp] = useState(false);

  const daysSinceBackup = useMemo(() => {
    if (!data.settings.lastBackupAt) return null;
    const ms = Date.now() - new Date(data.settings.lastBackupAt).getTime();
    if (!Number.isFinite(ms) || ms < 0) return 0;
    return Math.floor(ms / 86400000);
  }, [data.settings.lastBackupAt]);

  const shouldShow = useMemo(() => {
    if (dismissed || justBackedUp) return false;
    if (transactions.length < MIN_TRANSACTIONS) return false;
    if (daysSinceBackup === null) return true;
    return daysSinceBackup >= REMINDER_DAYS;
  }, [dismissed, justBackedUp, transactions.length, daysSinceBackup]);

  if (!shouldShow) return null;

  const handleBackupNow = () => {
    const payload = exportBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`masrofy-backup-${stamp}.json`, payload, "application/json;charset=utf-8;");
    setJustBackedUp(true);
  };

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
    setDismissed(true);
  };

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-300/60 bg-warning-soft px-4 py-3 text-xs animate-fade-in">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-500/15 text-warning">
          <i className="ri-shield-check-line text-base" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-foreground-950">تذكير بالنسخ الاحتياطي</p>
          <p className="text-[11px] text-foreground-600">
            {daysSinceBackup === null
              ? `لديك ${transactions.length} معاملة بدون نسخة احتياطية حتى الآن. احفظ نسخة JSON لأمان بياناتك.`
              : `مرّ ${daysSinceBackup} يومًا منذ آخر نسخة احتياطية. يُفضّل حفظ نسخة جديدة على جهازك.`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleBackupNow}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary-600 px-3 text-[11px] font-semibold text-background-50 transition-colors hover:bg-primary-700"
        >
          <i className="ri-download-cloud-2-line text-sm" aria-hidden="true" />
          تنزيل نسخة الآن
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="إخفاء التذكير"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 transition-colors hover:bg-background-200/60"
        >
          <i className="ri-close-line text-base" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
