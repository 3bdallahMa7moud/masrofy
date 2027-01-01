import { MONTH_NAMES, WEEKDAY_SHORT } from "@/data/defaults";

export function uid(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatNumber(value: number, maxDecimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatMoney(value: number, options?: { compact?: boolean; currency?: boolean }): string {
  const safe = Number.isFinite(value) ? value : 0;
  const withCurrency = options?.currency !== false;
  if (options?.compact) {
    const abs = Math.abs(safe);
    let short: string;
    if (abs >= 1000000) short = `${formatNumber(safe / 1000000, 1)} مليون`;
    else if (abs >= 1000) short = `${formatNumber(safe / 1000, 1)} ألف`;
    else short = formatNumber(safe, 0);
    return withCurrency ? `${short} ج.م` : short;
  }
  return withCurrency ? `${formatNumber(safe)} ج.م` : formatNumber(safe);
}

export function formatSigned(value: number): string {
  const prefix = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${prefix}${formatMoney(Math.abs(value))}`;
}

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function monthKeyOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function monthKeyOfDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function validMonth(value: string) {
  return /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value);
}

export function currentMonthKey(): string {
  return monthKeyOfDate(new Date());
}

export function monthLabel(key: string): string {
  const [year, month] = key.split("-");
  const index = Number(month) - 1;
  if (!Number.isFinite(index) || !MONTH_NAMES[index]) return key;
  return `${MONTH_NAMES[index]} ${year}`;
}

export function monthLabelShort(key: string): string {
  const [year, month] = key.split("-");
  const index = Number(month) - 1;
  if (!MONTH_NAMES[index]) return key;
  return `${MONTH_NAMES[index]} ${String(year).slice(2)}`;
}

export function addMonths(key: string, delta: number): string {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return monthKeyOfDate(date);
}

export function daysInMonth(key: string): number {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month, 0).getDate();
}

export function formatDate(iso: string, withTime = false): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const day = date.getDate();
  const month = MONTH_NAMES[date.getMonth()];
  const base = `${day} ${month} ${date.getFullYear()}`;
  if (!withTime) return base;
  let hours = date.getHours();
  const minutes = pad2(date.getMinutes());
  const period = hours >= 12 ? "م" : "ص";
  hours = hours % 12 || 12;
  return `${base} · ${hours}:${minutes} ${period}`;
}

export function formatDayShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getDate()} ${MONTH_NAMES[date.getMonth()]} · ${WEEKDAY_SHORT[date.getDay()]}`;
}

export function relativeDay(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const diff = Math.round(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() -
      new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
      86400000,
  );
  if (diff === 0) return "اليوم";
  if (diff === 1) return "أمس";
  if (diff > 1 && diff < 7) return `قبل ${diff} أيام`;
  return formatDayShort(iso);
}

export function toDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(
    date.getMinutes(),
  )}`;
}

export function nowDateTimeInput(): string {
  return toDateTimeInput(new Date().toISOString());
}

export function fromDateTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}

export function dailyAverageLabel(month: string, average: number): string {
  return `${monthLabel(month)} · متوسط المصروف اليومي ${formatMoney(average)}`;
}

export function percentChange(current: number, previous: number): number | null {
  if (!previous) return current ? 100 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}