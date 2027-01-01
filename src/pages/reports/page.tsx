import { validMonth } from "@/lib/format";
import { useSearchParams } from "react-router-dom";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import MonthNav from "@/components/ui/MonthNav";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import { addMonths, currentMonthKey, formatMoney, monthLabel, monthLabelShort, percentChange } from "@/lib/format";
import {
  DEBT_PAYMENT_CATEGORY_ID,
  isExpenseLike,
  monthlySeries,
  monthTransactions,
} from "@/lib/selectors";
import { computeFinancialHealthScore, computeWeekdaySpending, cycleStats } from "@/lib/insights";
import { downloadFile, transactionsToCsv } from "@/lib/csv";

function ReportTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-background-200 bg-background-50 px-3 py-2 shadow-card">
      <p className="mb-1 text-[11px] text-foreground-500">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-1.5 text-[11px]">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-foreground-600">{entry.name}</span>
          <span className="font-semibold tabular-nums text-foreground-950">{formatMoney(Number(entry.value))}</span>
        </div>
      ))}
    </div>
  );
}

function HealthGauge({ score, label, tone }: { score: number; label: string; tone: "income" | "warning" | "expense" }) {
  const r = 74;
  const semiCirc = Math.PI * r;
  const offset = semiCirc - (semiCirc * Math.min(100, Math.max(0, score))) / 100;
  const stroke = tone === "income" ? "#129a73" : tone === "warning" ? "#c9983a" : "#d95b43";
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-32 w-56">
        <svg viewBox="0 0 180 106" className="h-full w-full" aria-hidden="true">
          <path d="M 16 94 A 74 74 0 0 1 164 94" fill="none" stroke="var(--line)" strokeWidth="14" strokeLinecap="round" />
          <path
            d="M 16 94 A 74 74 0 0 1 164 94"
            fill="none"
            stroke={stroke}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={semiCirc}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center text-center">
          <strong className="font-heading text-3xl font-extrabold tabular-nums text-foreground-950">
            {score} <span className="text-sm font-normal text-foreground-400">/ 100</span>
          </strong>
        </div>
      </div>
      <span
        className={`mt-1 rounded-full px-3 py-1 text-xs font-bold ${
          tone === "income" ? "bg-income-soft text-income" : tone === "warning" ? "bg-warning-soft text-warning" : "bg-expense-soft text-expense"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

export default function ReportsPage() {
  const { data, balances, transactions, categories, accounts } = useFinance();
  const [params] = useSearchParams();
  const selected = params.get("month") ?? "";
  const [month, setMonth] = useState(validMonth(selected) ? selected : currentMonthKey());
  const isDark = data.settings.theme === "dark";

  const cycleStartDay = data.settings.cycleStartDay || 1;
  const stats = useMemo(() => cycleStats(transactions, month, cycleStartDay), [transactions, month, cycleStartDay]);
  const monthList = useMemo(() => (stats.cycle.isCustom ? stats.list : monthTransactions(transactions, month)), [stats.cycle.isCustom, stats.list, transactions, month]);
  const months = useMemo(() => Array.from({ length: 6 }, (_, index) => addMonths(month, index - 5)), [month]);
  const series = useMemo(() => monthlySeries(transactions, months), [transactions, months]);
  const health = useMemo(() => computeFinancialHealthScore(data, balances, month), [data, balances, month]);
  const weekdays = useMemo(() => computeWeekdaySpending(transactions, month, cycleStartDay), [transactions, month, cycleStartDay]);

  const periods = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekStart = startOfDay - 6 * 86400000;
    const yearPrefix = month.slice(0, 4);
    let today = 0;
    let week = 0;
    let year = 0;
    let yearIncome = 0;
    transactions.forEach((tx) => {
      const expenseLike = isExpenseLike(tx);
      if (!expenseLike && tx.kind !== "income") return;
      const time = new Date(tx.date).getTime();
      const inYear = new Date(tx.date).getFullYear().toString() === yearPrefix;
      if (inYear) {
        if (expenseLike) year += tx.amount;
        else yearIncome += tx.amount;
      }
      if (!expenseLike) return;
      if (time >= startOfDay) today += tx.amount;
      if (time >= weekStart) week += tx.amount;
    });
    return { today, week, year, yearIncome };
  }, [transactions, month]);

  const topCategories = useMemo(
    () =>
      Object.entries(stats.byCategory)
        .map(([id, value]) => {
          if (id === DEBT_PAYMENT_CATEGORY_ID) return { id, name: "سداد ديون", color: "#C94F5A", value };
          const category = categories.find((item) => item.id === id);
          return { id, name: category?.name || "أخرى", color: category?.color || "#8A8F98", value };
        })
        .sort((a, b) => b.value - a.value),
    [stats.byCategory, categories],
  );

  const largest = useMemo(
    () => monthList.filter((tx) => isExpenseLike(tx)).sort((a, b) => b.amount - a.amount).slice(0, 5),
    [monthList],
  );

  const prev = cycleStats(transactions, addMonths(month, -1), cycleStartDay);
  const expenseChange = percentChange(stats.expense, prev.expense);
  const trendData = series.map((item) => ({ name: monthLabelShort(item.month), دخل: item.income, مصروف: item.expense }));

  const handleExport = () => {
    const csv = transactionsToCsv(monthList, accounts, categories);
    downloadFile(`masrofy-report-${month}.csv`, csv, "text/csv;charset=utf-8;");
  };

  return (
    <>
      <PageHeader
        title="التقارير والتحليلات"
        subtitle={stats.cycle.isCustom ? `تحليل وفق دورة الراتب: ${stats.cycle.label}` : "مؤشر صحتك المالية، سلوك الإنفاق الأسبوعي، ومقارنة الشهور."}
        actions={
          <>
            <MonthNav month={month} onChange={setMonth} />
            <Button variant="outline" icon="ri-printer-line" onClick={() => window.print()}>
              تصدير PDF
            </Button>
            <Button variant="outline" icon="ri-download-2-line" onClick={handleExport}>
              CSV
            </Button>
          </>
        }
      />

      {/* Analytics Studio Hero: Health Score + Weekday Spending */}
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader title="مؤشر الصحة المالية" subtitle="تقييم شامل مبني على ٤ محاور حقيقية" icon="ri-heart-pulse-line" />
          <HealthGauge score={health.score} label={health.label} tone={health.tone} />
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            {health.pillars.map((p) => (
              <div key={p.name} className="rounded-xl bg-background-100 px-3 py-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-foreground-800">{p.name}</span>
                  <strong className="tabular-nums text-primary-700">{p.score}/{p.max}</strong>
                </div>
                <p className="mt-0.5 truncate text-[10.5px] text-foreground-500">{p.detail}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader
            title="الإنفاق حسب أيام الأسبوع"
            subtitle="تمييز نهاية الأسبوع (الجمعة والسبت) باللون الذهبي لكشف قفزات الصرف"
            icon="ri-bar-chart-box-line"
            action={
              <div className="flex items-center gap-3 text-[11px] text-foreground-500">
                <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#0e7c66]" />أيام الأسبوع</span>
                <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#c9983a]" />ويك إند</span>
              </div>
            }
          />
          <div className="h-[230px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdays} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} width={48}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <Tooltip content={<ReportTooltip />} cursor={{ fill: isDark ? "#26302d" : "#f2f0ea" }} />
                <Bar dataKey="amount" name="المصروف" radius={[8, 8, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                  {weekdays.map((d) => (
                    <Cell key={d.dayIndex} fill={d.isWeekend ? "#c9983a" : isDark ? "#36d3a3" : "#0e7c66"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <section className="section-stats mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="مصروف اليوم" value={formatMoney(periods.today)} tone="expense" icon="ri-time-line" />
        <StatCard label="مصروف آخر ٧ أيام" value={formatMoney(periods.week)} tone="accent" icon="ri-calendar-event-line" />
        <StatCard label={"مصروف " + monthLabel(month)} value={formatMoney(stats.expense)} tone="primary" icon="ri-calendar-2-line" />
        <StatCard label={"دخل سنة " + month.slice(0, 4)} value={formatMoney(periods.yearIncome)} tone="income" icon="ri-funds-line" />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="مقارنة الدخل والمصروفات"
            subtitle="آخر ٦ شهور حتى الشهر المحدد"
            icon="ri-bar-chart-2-line"
            action={
              <span className="rounded-full bg-background-100 px-2.5 py-1 text-[10px] font-medium text-foreground-500">
                {expenseChange === null
                  ? "لا مقارنة متاحة"
                  : `${expenseChange > 0 ? "زيادة" : "انخفاض"} ${Math.abs(Math.round(expenseChange))}% عن الشهر السابق`}
              </span>
            }
          />
          <div className="h-[250px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} width={50}
                  tickFormatter={(value) => (value >= 1000 ? `${Math.round(value / 1000)}k` : String(value))} />
                <Tooltip content={<ReportTooltip />} cursor={{ fill: isDark ? "#26302d" : "#f2f0ea" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="دخل" fill={isDark ? "#5bceb5" : "#12816c"} radius={[7, 7, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                <Bar dataKey="مصروف" fill={isDark ? "#f89980" : "#eb815f"} radius={[7, 7, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="أكثر التصنيفات استهلاكًا" subtitle={`خلال ${monthLabel(month)}`} icon="ri-pie-chart-line" />
          {topCategories.length ? (
            <ul className="space-y-3">
              {topCategories.slice(0, 7).map((item) => (
                <li key={item.id}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="truncate text-foreground-700">{item.name}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground-950">{formatMoney(item.value)}</span>
                  </div>
                  <div className="mt-1.5">
                    <Progress value={item.value} max={topCategories[0].value} color={item.color} heightClassName="h-1.5" />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="ri-pie-chart-2-line" title="لا توجد مصروفات" description="لا توجد بيانات لهذا الشهر بعد." compact />
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="أعلى المصروفات" subtitle={`أكبر ٥ مصروفات في ${monthLabel(month)}`} icon="ri-arrow-up-line" />
        {largest.length ? (
          <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {largest.map((tx, index) => {
              const category = categories.find((item) => item.id === tx.categoryId);
              return (
                <li key={tx.id} className="flex items-center gap-3 rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background-100 text-[11px] font-semibold text-foreground-600">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground-950">{tx.title}</p>
                    <p className="text-[11px] text-foreground-500">
                      {tx.splits?.map((p) => categories.find((c) => c.id === p.categoryId)?.name).join(" + ") || category?.name || "بدون تصنيف"}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-expense">{formatMoney(tx.amount)}</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <EmptyState icon="ri-receipt-line" title="لا توجد مصروفات مسجلة" description="سجّل مصروفاتك لتظهر أكبر بنود الصرف." compact />
        )}
      </Card>
    </>
  );
}
