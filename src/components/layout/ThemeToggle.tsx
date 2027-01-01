import { useFinance } from "@/context/FinanceContext";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { data, setTheme } = useFinance();
  const isDark = data.settings.theme === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "التبديل إلى الوضع النهاري" : "التبديل إلى الوضع الليلي"}
      title={isDark ? "الوضع النهاري" : "الوضع الليلي"}
      className={`tool-button flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-background-200 bg-background-50 text-foreground-600 transition-colors hover:border-primary-300 hover:text-primary-700 ${className}`}
    >
      <i className={`${isDark ? "ri-sun-line" : "ri-moon-line"} text-base`} aria-hidden="true" />
    </button>
  );
}