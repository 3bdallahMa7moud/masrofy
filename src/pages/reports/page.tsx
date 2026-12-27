import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import MonthNav from "@/components/ui/MonthNav";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import { addMonths, currentMonthKey, formatMoney, monthLabel, monthLabelShort, percentChange } from "@/lib/format";
import {
  DEBT_PAYMENT_CATEGORY_ID,
  isExpenseLike,
  monthStats,
  monthlySeries,
  monthTransactions,
} from "@/lib/selectors";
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

export default function ReportsPage() {
  const { data, transactions, categories, accounts } = useFinance();
  const [month, setMonth] = useState(currentMonthKey());
  const isDark = data.settings.theme === "dark";

  const stats = useMemo(() => monthStats(transactions, month), [transactions, month]);
  const monthList = useMemo(() => monthTransactions(transactions, month), [transactions, month]);
  const months = useMemo(() => Array.from({ length: 6 }, (_, index) => addMonths(month, index - 5)), [month]);
  const series = useMemo(() => monthlySeries(transactions, months), [transactions, months]);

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
          if (id === DEBT_PAYMENT_CATEGORY_ID) {
            return { id, name: "سداد ديون", color: "#C94F5A", value };
          }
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

  const prev = monthStats(transactions, addMonths(month, -1));
  const expenseChange = percentChange(stats.expense, prev.expense);
  const trendData = series.map((item) => ({ name: monthLabelShort(item.month), دخل: item.income, مصروف: item.expense }));

  const handleExport = () => {
    const csv = transactionsToCsv(monthList, accounts, categories);
    downloadFile(`masrofy-report-${month}.csv`, csv, "text/csv;charset=utf-8;");
  };

  const hasAnyExpense = monthList.some((tx) => isExpenseLike(tx));

  return (
    <>
      <PageHeader
        title="التقارير والتحليلات"
        subtitle="افهم أين تذهب أموالك وقارن أداءك بين الشهور."
        actions={
          <>
            <MonthNav month={month} onChange={setMonth} />
            <Button variant="outline" icon="ri-download-2-line" onClick={handleExport}>
              تصدير CSV
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">مصروف اليوم</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-expense">{formatMoney(periods.today)}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">مصروف آخر ٧ أيام</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-expense">{formatMoney(periods.week)}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">مصروف {monthLabel(month)}</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">{formatMoney(stats.expense)}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">مصروف سنة {month.slice(0, 4)}</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">{formatMoney(periods.year)}</p>
        </div>
      </div>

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
                  : `${expenseChange > 0 ? "زيادة" : "انخفاض"} ${Math.abs(Math.round(expenseChange))}% مقارنة بالشهر السابق`}
              </span>
            }
          />
          <div className="h-[260px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#2f3b37" : "#e6e3db"} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: isDark ? "#9aa8a3" : "#6f7a75" }} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: isDark ? "#9aa8a3" : "#6f7a75" }}
                  tickLine={false}
                  axisLine={false}
                  width={50}
                  tickFormatter={(value) => (value >= 1000 ? `${Math.round(value / 1000)}k` : String(value))}
                />
                <Tooltip content={<ReportTooltip />} cursor={{ fill: isDark ? "#26302d" : "#f2f0ea" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="دخل" fill="#2f8f6b" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="مصروف" fill="#c9544f" radius={[4, 4, 0, 0]} maxBarSize={26} />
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

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="أعلى المصروفات" subtitle={`أكبر ٥ مصروفات في ${monthLabel(month)}`} icon="ri-arrow-up-line" />
          {largest.length ? (
            <ol className="space-y-2">
              {largest.map((tx, index) => {
                const category = categories.find((item) => item.id === tx.categoryId);
                return (
                  <li key={tx.id} className="flex items-center gap-3 rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background-100 text-[11px] font-semibold text-foreground-600">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground-950">{tx.title}</p>
                      <p className="text-[11px] text-foreground-500">{category?.name || "بدون تصنيف"}</p>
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

        <Card>
          <CardHeader title="اتجاه الإنفاق والملخص" subtitle="مؤشرات سريعة للشهر المحدد" icon="ri-line-chart-line" />
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-lg bg-income-soft px-3 py-2">
              <span className="text-foreground-700">إجمالي الدخل</span>
              <span className="font-semibold tabular-nums text-income">{formatMoney(stats.income)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-expense-soft px-3 py-2">
              <span className="text-foreground-700">إجمالي المصروفات</span>
              <span className="font-semibold tabular-nums text-expense">{formatMoney(stats.expense)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-background-100 px-3 py-2">
              <span className="text-foreground-700">الصافي</span>
              <span className={`font-semibold tabular-nums ${stats.net >= 0 ? "text-income" : "text-expense"}`}>{formatMoney(stats.net)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-background-100 px-3 py-2">
              <span className="text-foreground-700">معدل الإنفاق اليومي</span>
              <span className="font-semibold tabular-nums text-foreground-950">
                {formatMoney(stats.expense / Math.max(stats.byDay.length, 1))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-background-100 px-3 py-2">
              <span className="text-foreground-700">عدد المعاملات</span>
              <span className="font-semibold tabular-nums text-foreground-950">{stats.count}</span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-background-100 px-3 py-2">
              <span className="text-foreground-700">دخل سنة {month.slice(0, 4)}</span>
              <span className="font-semibold tabular-nums text-income">{formatMoney(periods.yearIncome)}</span>
            </div>
          </div>

          {hasAnyExpense ? (
            <div className="mt-3 rounded-xl border border-background-200 bg-background-50 p-3">
              <p className="text-[11px] leading-5 text-foreground-600">
                {stats.expense > prev.expense
                  ? `مصروفاتك أعلى من ${monthLabel(addMonths(month, -1))} بمقدار ${formatMoney(stats.expense - prev.expense)}.`
                  : stats.expense < prev.expense
                    ? `أحسنت، مصروفاتك أقل من ${monthLabel(addMonths(month, -1))} بمقدار ${formatMoney(prev.expense - stats.expense)}.`
                    : "مصروفاتك متساوية تقريبًا مع الشهر السابق."}
              </p>
            </div>
          ) : null}
        </Card>
      </div>
    </>
  );
}