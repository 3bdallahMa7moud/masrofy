import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useFinance } from "@/context/FinanceContext";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import MonthNav from "@/components/ui/MonthNav";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import TransactionRow from "@/components/transaction/TransactionRow";
import { CategoryPieChart, DailyExpenseChart } from "@/pages/dashboard/components/Charts";
import QuickPresetsCard from "@/pages/dashboard/components/QuickPresetsCard";
import {
  addMonths,
  currentMonthKey,
  dailyAverageLabel,
  formatMoney,
  monthLabel,
  percentChange,
} from "@/lib/format";
import {
  assetsTotals,
  dailyAverage,
  debtsTotals,
  goalsTotal,
  installmentsSummary,
  monthStats,
  monthTransactions,
  recurringMonthlyTotals,
} from "@/lib/selectors";

export default function Dashboard() {
  const { data, accounts, categories, transactions, balances, netWorth } = useFinance();
  const { openQuickAdd } = useQuickAdd();
  const [month, setMonth] = useState(currentMonthKey());

  const stats = useMemo(() => monthStats(transactions, month), [transactions, month]);
  const prevStats = useMemo(() => monthStats(transactions, addMonths(month, -1)), [transactions, month]);
  const average = useMemo(() => dailyAverage(transactions, month), [transactions, month]);
  const expenseChange = percentChange(stats.expense, prevStats.expense);
  const accountsTotal = useMemo(
    () => Object.values(balances).reduce((sum, value) => sum + value, 0),
    [balances],
  );
  const debts = useMemo(() => debtsTotals(data.debts), [data.debts]);
  const goalsTotalValue = useMemo(() => goalsTotal(data.goals), [data.goals]);
  const assetsTotalValue = useMemo(() => assetsTotals(data.assets).value, [data.assets]);
  const recurringSummary = useMemo(() => recurringMonthlyTotals(data.recurring), [data.recurring]);
  const instSummary = useMemo(() => installmentsSummary(data.installments), [data.installments]);
  const budget = data.budgets[month];
  const monthList = useMemo(() => monthTransactions(transactions, month), [transactions, month]);
  const recent = useMemo(
    () => [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 6),
    [transactions],
  );
  const isDark = data.settings.theme === "dark";
  const accountName = (id?: string) => accounts.find((account) => account.id === id)?.name;

  return (
    <>
      <PageHeader
        title="لوحة التحكم"
        subtitle={`نظرة شاملة على أموالك في ${monthLabel(month)}`}
        actions={<MonthNav month={month} onChange={setMonth} />}
      />

      <section className="mb-4 overflow-hidden rounded-3xl bg-primary-600 p-5 text-background-50 shadow-card md:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs text-background-50/80">
              <i className="ri-wallet-3-line text-sm" aria-hidden="true" />
              إجمالي الأموال التي أمتلكها
            </p>
            <p className="mt-2 font-heading text-3xl font-semibold tabular-nums md:text-4xl">{formatMoney(netWorth)}</p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[11px]">
              <span className="text-background-50/85">
                في الحسابات: <strong className="font-semibold tabular-nums text-background-50">{formatMoney(accountsTotal, { compact: true })}</strong>
              </span>
              <span className="text-background-50/85">
                مدخرات: <strong className="font-semibold tabular-nums text-background-50">{formatMoney(goalsTotalValue, { compact: true })}</strong>
              </span>
              {assetsTotalValue > 0 ? (
                <span className="text-background-50/85">
                  ذهب وعملات: <strong className="font-semibold tabular-nums text-background-50">{formatMoney(assetsTotalValue, { compact: true })}</strong>
                </span>
              ) : null}
              <span className="text-background-50/85">
                لي عند الآخرين: <strong className="font-semibold tabular-nums text-background-50">{formatMoney(debts.lentOutstanding, { compact: true })}</strong>
              </span>
              <span className="text-background-50/85">
                عليّ للآخرين: <strong className="font-semibold tabular-nums text-background-50">{formatMoney(debts.borrowedOutstanding, { compact: true })}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
            <button
              type="button"
              onClick={() => openQuickAdd("expense")}
              className="flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-background-50 px-5 text-sm font-semibold text-primary-800 transition-transform active:scale-95"
            >
              <i className="ri-add-line text-lg" aria-hidden="true" />
              إضافة مصروف
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd("income")}
              className="flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-background-50/40 px-5 text-sm font-semibold text-background-50 transition-colors hover:bg-background-50/10"
            >
              <i className="ri-arrow-down-line text-lg" aria-hidden="true" />
              إضافة دخل
            </button>
          </div>
        </div>
      </section>

      {recurringSummary.dueCount > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary-300/60 bg-primary-50 px-4 py-3 text-xs text-primary-800 dark:bg-primary-50 dark:text-primary-800">
          <span className="flex items-center gap-2 font-medium">
            <i className="ri-repeat-2-line text-base" aria-hidden="true" />
            لديك {recurringSummary.dueCount} معاملة متكررة أو اشتراك حان موعد تسجيلها الآن.
          </span>
          <Link
            to="/recurring"
            className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-[11px] font-semibold text-background-50 transition-colors hover:bg-primary-700"
          >
            مراجعة وتسجيل
            <i className="ri-arrow-left-line" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      <QuickPresetsCard />

      <section className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={`دخل ${monthLabel(month)}`}
          value={formatMoney(stats.income)}
          icon="ri-arrow-down-line"
          tone="income"
          hint={`${stats.incomeCount} معاملة دخل`}
        />
        <StatCard
          label="مصروفات الشهر"
          value={formatMoney(stats.expense)}
          icon="ri-arrow-up-line"
          tone="expense"
          hint={`${stats.expenseCount} معاملة مصروف`}
        />
        <StatCard
          label="صافي الدخل"
          value={formatMoney(stats.net)}
          icon="ri-scales-3-line"
          tone={stats.net >= 0 ? "primary" : "expense"}
          hint={stats.net >= 0 ? "الفائض بعد خصم المصروفات" : "أكثر مما دخلت هذا الشهر"}
        />
        <StatCard
          label="متوسط المصروف اليومي"
          value={formatMoney(average)}
          icon="ri-calendar-line"
          tone="accent"
          hint={
            expenseChange === null
              ? "لا توجد بيانات للشهر السابق"
              : `${expenseChange > 0 ? "أعلى" : "أقل"} بنسبة ${Math.abs(Math.round(expenseChange))}% من ${monthLabel(addMonths(month, -1))}`
          }
        />
      </section>

      <section className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="توزيع المصروفات" subtitle="حسب التصنيفات خلال الشهر" icon="ri-pie-chart-2-line" />
          <CategoryPieChart byCategory={stats.byCategory} categories={categories} isDark={isDark} />
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader
            title="المصروفات خلال أيام الشهر"
            subtitle={`إجمالي ${formatMoney(stats.expense)} موزعة على ${stats.byDay.length} يوم`}
            icon="ri-line-chart-line"
            action={
              <span className="rounded-full bg-background-100 px-2.5 py-1 text-[10px] font-medium text-foreground-500">
                متوسط يومي {formatMoney(average, { compact: true })}
              </span>
            }
          />
          <DailyExpenseChart byDay={stats.byDay} isDark={isDark} />
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="آخر المعاملات"
            subtitle={`${monthList.length} معاملة في ${monthLabel(month)}`}
            icon="ri-history-line"
            action={
              <Link
                to="/transactions"
                className="whitespace-nowrap rounded-lg bg-background-100 px-2.5 py-1.5 text-[11px] font-medium text-foreground-700 transition-colors hover:bg-background-200"
              >
                عرض الكل
              </Link>
            }
          />
          {recent.length ? (
            <div className="divide-y divide-background-100">
              {recent.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  categories={categories}
                  accountName={accountName(tx.kind === "income" ? tx.accountId : tx.accountId)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon="ri-receipt-line"
              title="لا توجد معاملات بعد"
              description="ابدأ بتسجيل أول مصروف أو دخل لترى ملخصك المالي هنا."
              action={
                <Button icon="ri-add-line" onClick={() => openQuickAdd("expense")}>
                  سجّل أول مصروف
                </Button>
              }
            />
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="ميزانية الشهر" subtitle="مدى التزامك بالحد المحدد" icon="ri-pie-chart-line" />
            {budget?.total ? (
              <div>
                <div className="flex items-end justify-between gap-2">
                  <span className="font-heading text-lg font-semibold tabular-nums text-foreground-950">
                    {formatMoney(stats.expense)}
                  </span>
                  <span className="text-[11px] text-foreground-500">من {formatMoney(budget.total)}</span>
                </div>
                <div className="mt-2">
                  <Progress
                    value={stats.expense}
                    max={budget.total}
                    color={stats.expense > budget.total ? "#c9544f" : stats.expense / budget.total > 0.8 ? "#c48b2c" : "#2f8f6b"}
                    heightClassName="h-2.5"
                  />
                </div>
                <p className="mt-2 text-[11px] text-foreground-500">
                  {stats.expense > budget.total
                    ? `تجاوزت الميزانية بـ ${formatMoney(stats.expense - budget.total)}`
                    : `متبقي ${formatMoney(Math.max(budget.total - stats.expense, 0))} حتى نهاية الشهر`}
                </p>
                <Link
                  to="/budgets"
                  className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-primary-700 hover:underline"
                >
                  إدارة الميزانية
                  <i className="ri-arrow-left-line" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-background-300 bg-background-100/60 p-4 text-center">
                <p className="text-xs text-foreground-600">لم تحدد ميزانية لهذا الشهر بعد.</p>
                <Link
                  to="/budgets"
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700 hover:underline"
                >
                  <i className="ri-add-line" aria-hidden="true" />
                  تحديد ميزانية الشهر
                </Link>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="نظرة سريعة" subtitle="أهم أرقامك الآن" icon="ri-flashlight-line" />
            <ul className="space-y-2.5 text-xs">
              <li className="flex items-center justify-between gap-2">
                <span className="text-foreground-600">عدد المعاملات</span>
                <span className="font-semibold tabular-nums text-foreground-950">{transactions.length}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-foreground-600">أعلى مصروف بالشهر</span>
                <span className="font-semibold tabular-nums text-foreground-950">
                  {stats.largestExpense ? formatMoney(stats.largestExpense.amount) : "—"}
                </span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-foreground-600">أهداف الادخار</span>
                <span className="font-semibold tabular-nums text-foreground-950">{data.goals.length}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="text-foreground-600">ديون قائمة</span>
                <span className="font-semibold tabular-nums text-foreground-950">{data.debts.length}</span>
              </li>
              {instSummary.activeCount > 0 ? (
                <li className="flex items-center justify-between gap-2">
                  <span className="text-foreground-600">أقساط متبقية</span>
                  <span className="font-semibold tabular-nums text-expense">
                    {formatMoney(instSummary.remainingTotal, { compact: true })}
                  </span>
                </li>
              ) : null}
              <li className="flex items-center justify-between gap-2 border-t border-background-100 pt-2.5">
                <span className="text-foreground-600">صافي الشهر</span>
                <span className={`font-semibold tabular-nums ${stats.net >= 0 ? "text-income" : "text-expense"}`}>
                  {formatMoney(stats.net)}
                </span>
              </li>
            </ul>
          </Card>
        </div>
      </section>

      <p className="mt-6 text-center text-[10px] text-foreground-400">
        {dailyAverageLabel(month, average)} · جميع البيانات محفوظة على جهازك فقط
      </p>
    </>
  );
}