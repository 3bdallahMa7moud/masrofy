import { useState } from "react";
import { addMonths, currentMonthKey, monthLabel } from "@/lib/format";
import { MONTH_NAMES } from "@/data/defaults";
import Modal from "./Modal";

interface MonthNavProps {
  month: string;
  onChange: (month: string) => void;
  className?: string;
}

export default function MonthNav({ month, onChange, className = "" }: MonthNavProps) {
  const [year, setYear] = useState<number | null>(null);
  const select = (value: string) => { onChange(value); setYear(null); };
  return (
    <div className={"month-nav " + className}>
      <button type="button" disabled={month === "1000-01"} onClick={() => select(addMonths(month, -1))} aria-label="الشهر السابق">
        <i className="ri-arrow-right-s-line" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => setYear(Number(month.slice(0, 4)))} title="اختيار الشهر">
        <i className="ri-calendar-2-line" aria-hidden="true" />{monthLabel(month)}
      </button>
      <button type="button" disabled={month === "9999-12"} onClick={() => select(addMonths(month, 1))} aria-label="الشهر التالي">
        <i className="ri-arrow-left-s-line" aria-hidden="true" />
      </button>
      {year !== null && <Modal title="اختيار الشهر" size="sm" open onClose={() => setYear(null)}>
        <div className="flex items-center justify-between">
          <button className="tool-button" disabled={year <= 1000} aria-label="السنة السابقة" onClick={() => setYear(year - 1)}><i aria-hidden="true" className="ri-arrow-right-s-line"/></button>
          <strong>{year}</strong>
          <button className="tool-button" disabled={year >= 9999} aria-label="السنة التالية" onClick={() => setYear(year + 1)}><i aria-hidden="true" className="ri-arrow-left-s-line"/></button>
        </div>
        <div className="my-4 grid grid-cols-3 gap-2">
          {MONTH_NAMES.map((name, i) => {
            const value = year + "-" + String(i + 1).padStart(2, "0");
            return <button key={name} aria-pressed={value === month} onClick={() => select(value)}
              className="rounded-xl bg-background-100 py-3 text-sm font-medium hover:bg-primary-100 aria-pressed:bg-primary-600 aria-pressed:text-background-50">{name}</button>;
          })}
        </div>
        <button className="w-full py-2 text-sm font-semibold text-primary-700" onClick={() => select(currentMonthKey())}>العودة للشهر الحالي</button>
      </Modal>}
    </div>
  );
}
