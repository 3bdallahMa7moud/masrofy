import { addMonths, currentMonthKey, monthLabel } from "@/lib/format";

interface MonthNavProps {
  month: string;
  onChange: (month: string) => void;
  className?: string;
}

export default function MonthNav({ month, onChange, className = "" }: MonthNavProps) {
  const isCurrent = month === currentMonthKey();
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => onChange(addMonths(month, -1))}
        aria-label="الشهر السابق"
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-background-300 bg-background-50 text-foreground-700 transition-colors hover:border-primary-400 hover:text-primary-700"
      >
        <i className="ri-arrow-right-s-line text-lg" aria-hidden="true" />
      </button>
      <div className="relative">
        <input
          type="month"
          value={month}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
          }}
          aria-label="اختيار الشهر"
          className="h-9 w-[150px] cursor-pointer rounded-lg border border-background-300 bg-background-50 px-2.5 text-xs font-medium text-foreground-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
        />
      </div>
      <button
        type="button"
        onClick={() => onChange(addMonths(month, 1))}
        aria-label="الشهر التالي"
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-background-300 bg-background-50 text-foreground-700 transition-colors hover:border-primary-400 hover:text-primary-700"
      >
        <i className="ri-arrow-left-s-line text-lg" aria-hidden="true" />
      </button>
      {!isCurrent ? (
        <button
          type="button"
          onClick={() => onChange(currentMonthKey())}
          className="h-9 cursor-pointer rounded-lg bg-primary-50 px-2.5 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-100 dark:bg-primary-50 dark:text-primary-700"
        >
          هذا الشهر
        </button>
      ) : null}
      <span className="sr-only">{monthLabel(month)}</span>
    </div>
  );
}