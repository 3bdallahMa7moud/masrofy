import { useState } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Category } from "@/types";
import { addMonths, currentMonthKey, formatMoney, formatNumber, monthLabel } from "@/lib/format";
import { DEBT_PAYMENT_CATEGORY_ID } from "@/lib/selectors";
import Modal from "@/components/ui/Modal";

interface ChartTooltipProps {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string }[];
  label?: string | number;
}

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return <div className="chart-tip" dir="rtl">
    {label !== undefined && <strong>يوم {label}</strong>}
    {payload.map(entry => <p key={entry.name}>
      <span style={{ backgroundColor: entry.color }} />{entry.name}
      <b className="tabular-nums">{formatMoney(Number(entry.value))}</b>
    </p>)}
  </div>;
}

export function CategoryPieChart({ byCategory, categories }: { byCategory: Record<string, number>; categories: Category[] }) {
  const [details, setDetails] = useState(false);
  const data = Object.entries(byCategory).map(([id, value]) => {
    const category = categories.find(item => item.id === id);
    if (id === DEBT_PAYMENT_CATEGORY_ID) return { id, name: "سداد ديون", value, color: "#cd5c54" };
    return { id, name: category?.name || "أخرى", value, color: category?.color || "#8A8F98" };
  }).filter(item => item.value > 0).sort((a, b) => b.value - a.value);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const group = data.length > 5
    ? [...data.slice(0, 4), { id: "remaining", name: "باقي التصنيفات", color: "#92a8ad", value: data.slice(4).reduce((sum, item) => sum + item.value, 0) }]
    : data;

  const legend = (items: typeof data, full = false) => <ul className="category-key">
    {items.map(item => <li key={item.id}>
      <span style={{ background: item.color }} />
      <span className="min-w-0 flex-1 truncate" title={item.name}>{item.name}</span>
      {full && <b className="tabular-nums">{formatMoney(item.value)}</b>}
      <strong className="tabular-nums" dir="ltr">{formatNumber(100 * item.value / total, full ? 1 : 0)}%</strong>
    </li>)}
  </ul>;

  return <>
    <div className="dash-title">
      <h2>توزيع المصروفات</h2>
      {total > 0 && <button className="dash-link" onClick={() => setDetails(true)}>التفاصيل<i aria-hidden="true" className="ri-arrow-left-s-line"/></button>}
    </div>
    <div className="donut-layout">
      <div className="donut">
        {total ? <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={group} dataKey="value" nameKey="name" innerRadius="72%" outerRadius="98%"
              startAngle={90} endAngle={-270} paddingAngle={group.length > 1 ? 2 : 0}
              stroke="none" cornerRadius={4} isAnimationActive={false}>
              {group.map(item => <Cell key={item.id} fill={item.color}/>)}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer> : <div className="donut-empty" />}
        <div className="donut-label">
          <span>الإجمالي</span>
          <b className="tabular-nums">{formatMoney(total, { compact: total >= 100000, currency: false })}</b>
          <span>ج.م</span>
        </div>
      </div>
      {total ? legend(group) : <p className="chart-empty">لا توجد مصروفات في هذا الشهر</p>}
    </div>
    <Modal open={details} onClose={() => setDetails(false)} title="المصروفات حسب التصنيف">
      {legend(data, true)}
      <div className="mt-5 flex justify-between border-t border-background-200 pt-4 font-semibold">الإجمالي <span className="tabular-nums">{formatMoney(total)}</span></div>
    </Modal>
  </>;
}

export function DailyExpenseChart({ byDay, previous, month, budgetTotal }: { byDay: number[]; previous: number[]; month: string; budgetTotal?: number | null }) {
  const [cumulative, setCumulative] = useState(true);
  const selected = monthLabel(month);
  const comparison = monthLabel(addMonths(month, -1));
  const hasPrevious = previous.some(Boolean);
  const hasCurrent = byDay.some(Boolean);
  const visibleDays = month === currentMonthKey()
    ? Math.max(new Date().getDate(), byDay.reduce((day, value, i) => value > 0 ? i + 1 : day, 0))
    : byDay.length;
  let sum = 0;
  let lastSum = 0;
  const data = Array.from({ length: Math.max(byDay.length, hasPrevious ? previous.length : 0) }, (_, i) => {
    sum += byDay[i] || 0;
    lastSum += previous[i] || 0;
    return {
      day: i + 1,
      amount: i < visibleDays ? (cumulative ? sum : byDay[i]) : null,
      previous: i < previous.length ? (cumulative ? lastSum : previous[i]) : null,
    };
  });
  const tick = { fontSize: 11, fill: "var(--muted)" };
  return <>
    <div className="dash-title">
      <h2>حركة المصروفات</h2>
      <div className="chart-switch">
        <button aria-pressed={!cumulative} onClick={() => setCumulative(false)}>يومي</button>
        <button aria-pressed={cumulative} onClick={() => setCumulative(true)}>تراكمي</button>
      </div>
    </div>
    <div className="line-key">
      <span>{selected}</span>
      {hasPrevious && <span>{comparison}</span>}
      {cumulative && budgetTotal ? <span style={{ color: "#d95b43" }}>سقف الميزانية ({formatMoney(budgetTotal, { compact: true })})</span> : null}
    </div>
    <div className="expense-plot" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="dailyGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-green)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--chart-green)" stopOpacity={0.015} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 5" stroke="var(--line)" vertical={false} />
          <XAxis dataKey="day" tick={tick} tickLine={false} axisLine={false} tickMargin={10}
            ticks={[1, 5, 10, 15, 20, 25, data.length]} />
          <YAxis tick={tick} tickLine={false} axisLine={false} width={42} tickCount={5}
            tickFormatter={value => value >= 1000 ? formatNumber(value / 1000, 1) + "k" : formatNumber(value)} />
          {(hasPrevious || hasCurrent) && <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--muted)", strokeDasharray: "3 4" }}/>}
          {cumulative && budgetTotal ? (
            <ReferenceLine y={budgetTotal} stroke="#d95b43" strokeDasharray="6 4" strokeWidth={1.6} />
          ) : null}
          {hasPrevious && <Area type="monotone" dataKey="previous" name={comparison} stroke="#a4b7be" strokeDasharray="5 5" strokeWidth={2} fill="none" isAnimationActive={false} />}
          <Area type="monotone" dataKey="amount" name={selected} stroke="var(--chart-green)" strokeWidth={2.8}
            fill="url(#dailyGradient)" isAnimationActive={false} dot={visibleDays === 1} activeDot={{ r: 5, strokeWidth: 2 }}/>
        </AreaChart>
      </ResponsiveContainer>
      {!hasPrevious && !hasCurrent && <span className="chart-empty">لا توجد مصروفات في هذا الشهر</span>}
    </div>
  </>;
}
