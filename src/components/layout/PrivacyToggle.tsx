import { useFinance } from "@/context/FinanceContext";

export default function PrivacyToggle({ className = "" }: { className?: string }) {
  const { data, togglePrivacyMode } = useFinance();
  const hidden = data.settings.privacyMode;
  return (
    <button
      type="button"
      aria-pressed={hidden}
      onClick={togglePrivacyMode}
      aria-label={hidden ? "إظهار الأرقام والأرصدة" : "إخفاء الأرقام والأرصدة"}
      title={hidden ? "إظهار الأرقام" : "وضع الخصوصية (إخفاء الأرقام)"}
      className={`tool-button flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
        hidden
          ? "border-primary-400 bg-primary-50 text-primary-700"
          : "border-background-200 bg-background-50 text-foreground-600 hover:border-primary-300 hover:text-primary-700"
      } ${className}`}
    >
      <i className={`${hidden ? "ri-eye-off-line" : "ri-eye-line"} text-base`} aria-hidden="true" />
    </button>
  );
}
