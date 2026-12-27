import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Category } from "@/types";
import { formatMoney } from "@/lib/format";
import { DEBT_PAYMENT_CATEGORY_ID } from "@/lib/selectors";
import EmptyState from "@/components/ui/EmptyState";

interface ChartTooltipProps {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; payload?: Record<string, unknown> }[];
  label?: string | number;
}

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-background-200 bg-background-50 px-3 py-2 shadow-card">
      {label !== undefined ? <p className="mb-1 text-[11px] text-foreground-500">{label}</p> : null}
      {payload.map((entry) => (
        <div key={`${entry.name}-${entry.value}`} className="flex items-center gap-1.5 text-[11px]">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-foreground-600">{entry.name}</span>
          <span className="font-semibold tabular-nums text-foreground-950">{formatMoney(Number(entry.value))}</span>
        </div>
      ))}
    </div>
  );
}

export function CategoryPieChart({
  byCategory,
  categories,
  isDark,
}: {
  byCategory: Record<string, number>;
  categories: Category[];
  isDark: boolean;
}) {
  const data = Object.entries(byCategory)
    .map(([id, value]) => {
      if (id === DEBT_PAYMENT_CATEGORY_ID) {
        return { name: "سداد ديون", value, color: "#C94F5A" };
      }
      const category = categories.find((item) => item.id === id);
      return {
        name: category?.name || "أخرى",
        value,
        color: category?.color || "#8A8F98",
      };
    })
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  if (!data.length) {
    return <EmptyState icon="ri-pie-chart-2-line" title="لا توجد مصروفات هذا الشهر" description="سجّل أول مصروف ليظهر توزيع المصروفات حسب التصنيف." compact />;
  }

  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative mx-auto h-[190px] w-[190px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none">
              {data.map((item) => (
                <Cell key={item.name} fill={item.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] text-foreground-500">إجمالي المصروف</span>
          <span className="font-heading text-sm font-semibold tabular-nums text-foreground-950">
            {formatMoney(total, { compact: true })}
          </span>
        </div>
      </div>

      <ul className="flex-1 space-y-1.5">
        {data.slice(0, 6).map((item) => (
          <li key={item.name} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="min-w-0 flex-1 truncate text-foreground-700">{item.name}</span>
            <span className="shrink-0 tabular-nums text-foreground-500">
              {Math.round((item.value / total) * 100)}%
            </span>
            <span className="w-20 shrink-0 text-end text-[11px] font-medium tabular-nums text-foreground-900">
              {formatMoney(item.value, { compact: true })}
            </span>
          </li>
        ))}
      </ul>
      {isDark ? <span className="sr-only">الوضع الليلي</span> : null}
    </div>
  );
}

export function DailyExpenseChart({ byDay, isDark }: { byDay: number[]; isDark: boolean }) {
  const data = byDay.map((value, index) => ({ day: index + 1, value }));
  const hasData = data.some((item) => item.value > 0);

  if (!hasData) {
    return (
      <EmptyState
        icon="ri-line-chart-line"
        title="لا توجد حركة مصروفات"
        description="عند تسجيل مصروفات خلال الشهر سيظهر هنا منحنى الإنفاق اليومي."
        compact
      />
    );
  }

  const stroke = isDark ? "#6fd6b8" : "#0f7a63";
  const grid = isDark ? "#2f3b37" : "#e6e3db";
  const tick = isDark ? "#9aa8a3" : "#6f7a75";

  return (
    <div className="h-[220px] w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="dailyGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.35} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
          <XAxis dataKey="day" tick={{ fontSize: 10, fill: tick }} tickLine={false} axisLine={false} interval={4} />
          <YAxis tick={{ fontSize: 10, fill: tick }} tickLine={false} axisLine={false} width={48} tickFormatter={(value) => (value >= 1000 ? `${value / 1000}k` : String(value))} />
          <Tooltip content={<ChartTooltip />} />
          <Area type="monotone" dataKey="value" name="مصروف اليوم" stroke={stroke} strokeWidth={2} fill="url(#dailyGradient)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}