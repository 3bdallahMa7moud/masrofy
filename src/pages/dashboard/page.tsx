import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useFinance } from "@/context/FinanceContext";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { PageTools } from "@/components/ui/StatCard";
import MonthNav from "@/components/ui/MonthNav";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import BackupReminder from "@/components/layout/BackupReminder";
import Progress from "@/components/ui/Progress";
import Search from "@/components/layout/Search";
import TransactionRow from "@/components/transaction/TransactionRow";
import { CategoryPieChart, DailyExpenseChart } from "./components/Charts";
import { useDashboardLayout } from "./components/LayoutPicker";
import QuickPresetsCard from "./components/QuickPresetsCard";
import { validMonth, addMonths, currentMonthKey, formatMoney, formatNumber, monthLabel, percentChange } from "@/lib/format";
import {
  assetsTotals, daysElapsedInMonth, debtRemaining, debtsTotals, gam3eyasNetBalance, goalsTotal,
  installmentsSummary, monthTransactions, recurringMonthlyTotals,
} from "@/lib/selectors";
import {
  computeLocalInsights,
  computeNetWorthSeries,
  computeSafeToSpend,
  computeUpcomingObligations,
  cycleStats,
  formatDisplayUnit,
} from "@/lib/insights";
import "./dashboard.css";

function Money({ value }: { value: number }) {
  return <span className="amount tabular-nums"><bdi dir="ltr">{formatNumber(value)}</bdi> <small>ج.م</small></span>;
}

function WorthSparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const W = 280;
  const H = 74;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * W;
    const y = H - 8 - ((v - min) / span) * (H - 18);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = `M ${pts.join(" L ")}`;
  const area = `${line} L ${W},${H} L 0,${H} Z`;
  return (
    <svg className="worth-sparkline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="worthSpGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8ce7c6" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#8ce7c6" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#worthSpGrad)" />
      <path d={line} fill="none" stroke="#bdf3dd" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BalancePanel({ month }: { month: string }) {
  const { data, balances, netWorth, accounts } = useFinance();
  const { openQuickAdd } = useQuickAdd();
  const [show, setShow] = useState(false);
  const debts = debtsTotals(data.debts);
  const safe = useMemo(() => computeSafeToSpend(data, balances, month), [data, balances, month]);
  const sparkValues = useMemo(() => computeNetWorthSeries(data, 6).map((p) => p.value), [data]);
  const unit = data.settings.displayUnit || "EGP";

  const breakdown = [
    ["الحسابات", Object.values(balances).reduce((a, b) => a + b, 0), "/accounts", "ri-wallet-3-line"],
    ["مدخرات الأهداف", goalsTotal(data.goals), "/goals", "ri-flag-2-line"],
    ["الذهب والعملات", assetsTotals(data.assets).value, "/wealth", "ri-coins-line"],
    ["صافي الجمعيات", gam3eyasNetBalance(data.gam3eyas), "/wealth?tab=gam3eya", "ri-donut-chart-line"],
    ["ديون لي", debts.lentOutstanding, "/debts", "ri-arrow-left-down-line"],
    ["ديون عليّ", -debts.borrowedOutstanding, "/debts", "ri-arrow-right-up-line"],
  ] as const;

  return <section className="dash-pair overview" aria-label="الأرصدة الحالية">
    <div className="worth-card">
      <WorthSparkline values={sparkValues} />
      <div className="worth-head">صافي أموالي الآن
        <button onClick={() => setShow(true)} aria-label="تفاصيل صافي الأموال" title="تفاصيل صافي الأموال"><i aria-hidden="true" className="ri-information-line"/></button>
      </div>
      <Money value={netWorth}/>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`safe-pill tabular-nums ${safe.dailySafe < 0 ? "warn" : ""}`} title="المتبقي الآمن مقسوماً على الأيام المتبقية في الدورة">
          <i aria-hidden="true" className={safe.dailySafe < 0 ? "ri-alert-line" : "ri-shield-check-line"} />
          {safe.dailySafe < 0
            ? `تجاوزت الحد الآمن (${formatMoney(Math.abs(Math.round(safe.dailySafe)))}/يوم)`
            : `صافي الصرف اليومي الآمن: ${formatMoney(Math.round(safe.dailySafe))}`}
        </span>
        {unit !== "EGP" && (
          <span className="safe-pill tabular-nums">
            ≈ {formatDisplayUnit(netWorth, unit, data.assets)}
          </span>
        )}
      </div>
      <button className="worth-link mt-1.5" onClick={() => setShow(true)}>تفاصيل الرصيد <i aria-hidden="true" className="ri-arrow-left-s-line"/></button>
      <div className="worth-actions">
        <button onClick={() => openQuickAdd("expense")}><i aria-hidden="true" className="ri-add-line"/>إضافة مصروف</button>
        <button onClick={() => openQuickAdd("income")}><i aria-hidden="true" className="ri-arrow-left-down-line"/>إضافة دخل</button>
        <button onClick={() => openQuickAdd("transfer")}><i aria-hidden="true" className="ri-arrow-left-right-line"/>تحويل</button>
      </div>
    </div>

    <Card className="account-list">
      <div className="dash-title">
        <h2>حساباتي والمحافظ</h2>
        <Link className="dash-link" to="/accounts">عرض الكل<i aria-hidden="true" className="ri-arrow-left-s-line"/></Link>
      </div>
      <div className="mini-deck">
        {accounts.slice(0, 4).map((a) => (
          <Link
            key={a.id}
            to={"/transactions?account=" + encodeURIComponent(a.id)}
            className="mini-card"
            style={{ "--wallet": a.color } as React.CSSProperties}
          >
            <div className="flex items-center justify-between gap-2">
              <i className={`${a.icon} text-lg text-white/90`} aria-hidden="true" />
              <span className="wallet-card-chip !h-3.5 !w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="truncate text-[11.5px] font-medium text-white/80">{a.name}</p>
              <Money value={balances[a.id] || 0} />
            </div>
          </Link>
        ))}
      </div>
      {accounts.length > 4 && (
        <Link to="/accounts" className="mt-1 text-center text-xs font-medium text-primary-700 hover:underline">
          +{accounts.length - 4} حسابات أخرى
        </Link>
      )}
    </Card>

    <Modal open={show} onClose={() => setShow(false)} title="تفاصيل صافي الأموال"
      description="الأرصدة الحالية والمدخرات والأصول والجمعيات، مضافًا إليها ما لك ومخصومًا منها ما عليك من ديون.">
      {breakdown.map(([label, value, to, icon]) => <Link className="account-line" key={label} to={to}>
        <span className="ledger-icon text-primary-600 bg-primary-50"><i aria-hidden="true" className={icon}/></span>
        <span className="flex-1">{label}</span><Money value={value}/>
      </Link>)}
      <div className="mt-3 flex justify-between rounded-xl bg-primary-50 p-4 font-semibold text-primary-700">الصافي<Money value={netWorth}/></div>
    </Modal>
  </section>;
}

function Metric({ title, value, icon, tone, hint }: {
  title: string; value: number; icon: string; tone: string; hint: string;
}) {
  return <Card className={"month-metric " + tone}>
    <div><span className="ledger-icon"><i aria-hidden="true" className={icon}/></span>{title}</div>
    <Money value={value}/>
    <p>{hint}</p>
  </Card>;
}

function BudgetPanel({ month, expense }: { month: string; expense: number }) {
  const { data } = useFinance();
  const limit = data.budgets[month]?.total;
  const path = "/budgets?month=" + month;
  return <Card>
    <div className="dash-title">
      <h2>ميزانية الشهر</h2>
      <Link className="dash-link" to={path}>{limit ? "إدارة" : "تحديد الميزانية"}<i aria-hidden="true" className="ri-arrow-left-s-line"/></Link>
    </div>
    {limit ? <div className="budget-insight tabular-nums">
      <div><span><Money value={expense}/> من {formatMoney(limit)}</span><strong>{Math.round(100 * expense / limit)}%</strong></div>
      <Progress value={expense} max={limit} color={expense > limit ? "#cf5543" : expense > limit * .8 ? "#d4933e" : "var(--chart-green)"} heightClassName="h-2.5"/>
      <p className={expense > limit ? "text-expense" : ""}>
        {expense > limit ? "تجاوزت الميزانية بمقدار " : "المتبقي من الميزانية "}{formatMoney(Math.abs(expense - limit))}
      </p>
    </div> : <p className="mt-4 text-sm text-foreground-500">لم تحدد ميزانية لشهر {monthLabel(month)}.</p>}
  </Card>;
}

export default function Dashboard() {
  const { data, accounts, categories, transactions } = useFinance();
  const { openQuickAdd } = useQuickAdd();
  const [params, setParams] = useSearchParams();
  const selected = params.get("month") || "";
  const month = validMonth(selected) ? selected : currentMonthKey();
  const setMonth = (value: string) => setParams(value === currentMonthKey() ? {} : { month: value }, { replace: true });
  const { sections, picker, warning } = useDashboardLayout();
  const cycleStartDay = data.settings.cycleStartDay || 1;
  const stats = useMemo(() => cycleStats(transactions, month, cycleStartDay), [transactions, month, cycleStartDay]);
  const prev = useMemo(() => cycleStats(transactions, addMonths(month, -1), cycleStartDay), [transactions, month, cycleStartDay]);
  const days = stats.cycle.isCustom ? stats.cycle.daysElapsed : daysElapsedInMonth(month);
  const change = percentChange(stats.expense, prev.expense);
  const due = recurringMonthlyTotals(data.recurring).dueCount;
  const plans = installmentsSummary(data.installments);
  const insights = useMemo(() => computeLocalInsights(data, month), [data, month]);
  const obligations = useMemo(() => computeUpcomingObligations(data, 10), [data]);
  const budgetTotal = data.budgets[month]?.total;

  // Compact user-tracked Gold/FX reference pills
  const tickerAssets = useMemo(() => {
    const picked = new Map<string, { label: string; price: number; icon: string }>();
    for (const a of data.assets) {
      if (a.currentPricePerUnit <= 0) continue;
      if (a.kind === "gold_21" && !picked.has("g21")) picked.set("g21", { label: "ذهب 21", price: a.currentPricePerUnit, icon: "ri-coins-line" });
      if (a.kind === "gold_24" && !picked.has("g24")) picked.set("g24", { label: "ذهب 24", price: a.currentPricePerUnit, icon: "ri-vip-diamond-line" });
      if (a.kind === "usd" && !picked.has("usd")) picked.set("usd", { label: "USD", price: a.currentPricePerUnit, icon: "ri-money-dollar-circle-line" });
      if (a.kind === "eur" && !picked.has("eur")) picked.set("eur", { label: "EUR", price: a.currentPricePerUnit, icon: "ri-money-euro-circle-line" });
    }
    return Array.from(picked.values());
  }, [data.assets]);

  const recent = useMemo(() => (stats.cycle.isCustom ? stats.list : monthTransactions(transactions, month))
    .slice().sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 6), [stats.cycle.isCustom, stats.list, transactions, month]);
  const sinceLastMonth = change === null ? "لا توجد مقارنة سابقة" : change === 0 ? "مثل الشهر السابق"
    : (change > 0 ? "زيادة " : "انخفاض ") + formatNumber(Math.abs(change), 1) + "% عن الشهر السابق";

  const panels = {
    summary: <section className="metric-grid" aria-label={"ملخص " + monthLabel(month)}>
      <Metric title="دخل الشهر" value={stats.income} icon="ri-arrow-left-down-line" tone="inflow" hint={stats.incomeCount === 1 ? "معاملة دخل واحدة" : stats.incomeCount + " معاملة دخل"}/>
      <Metric title="مصروفات الشهر" value={stats.expense} icon="ri-arrow-right-up-line" tone="outflow" hint={stats.expenseCount === 1 ? "معاملة مصروف واحدة" : stats.expenseCount + " معاملة مصروف"}/>
      <Metric title="صافي الدخل" value={stats.net} icon="ri-wallet-3-line" tone="net" hint={stats.net < 0 ? "عجز بعد المصروفات" : "الدخل بعد المصروفات"}/>
      <Metric title="المتوسط اليومي" value={days ? stats.expense / days : 0} icon="ri-calendar-check-line" tone="average" hint={days ? "خلال " + days + " يوم" : "لم يبدأ الشهر بعد"}/>
    </section>,
    charts: <section className="dash-pair charts-row" aria-label="تحليل المصروفات">
      <Card className="trend-panel">
        <DailyExpenseChart byDay={stats.byDay} previous={prev.byDay} month={month} budgetTotal={budgetTotal}/>
        <div className="plot-footer tabular-nums"><i aria-hidden="true" className="ri-line-chart-line"/>إجمالي المصروفات · {sinceLastMonth}</div>
      </Card>
      <Card className="categories-panel"><CategoryPieChart byCategory={stats.byCategory} categories={categories}/></Card>
    </section>,
    activity: <section className="dash-pair">
      <Card>
        <div className="dash-title">
          <h2>آخر المعاملات <span className="count">{stats.count}</span></h2>
          <Link className="dash-link" to={"/transactions?month=" + month}>عرض الكل<i aria-hidden="true" className="ri-arrow-left-s-line"/></Link>
        </div>
        {recent.length ? <div className="recent-list">
          {recent.map(tx => <Link key={tx.id} to={"/transactions?tx=" + encodeURIComponent(tx.id)}>
            <TransactionRow transaction={tx} categories={categories} accountName={accounts.find(a => a.id === tx.accountId)?.name}/>
          </Link>)}
        </div> : <EmptyState icon="ri-receipt-line" title="لا توجد معاملات في هذا الشهر" compact
          action={<Button icon="ri-add-line" onClick={() => openQuickAdd("expense")}>إضافة معاملة</Button>}/>}
      </Card>
      <div className="activity-stack">
        <BudgetPanel month={month} expense={stats.expense}/>
        <Card>
          <div className="dash-title"><h2>نظرة سريعة</h2><Link className="dash-link" to={"/reports?month=" + month}>التقارير<i aria-hidden="true" className="ri-arrow-left-s-line"/></Link></div>
          <div className="details-list">
            <Link to="/transactions">كل المعاملات <strong>{transactions.length}</strong></Link>
            <Link to={"/cashflow?month=" + month}>توقعات ٩٠ يوم وSankey <i className="ri-arrow-left-line text-primary-600" aria-hidden="true" /></Link>
            <div>أكبر مصروف للشهر <strong className="tabular-nums">{stats.largestExpense ? formatMoney(stats.largestExpense.amount) : "—"}</strong></div>
            <Link to="/goals">أهداف الادخار <strong>{data.goals.length}</strong></Link>
            <Link to="/debts">ديون قائمة <strong>{data.debts.filter(d => debtRemaining(d) > 0).length}</strong></Link>
            {plans.activeCount > 0 && <Link to="/wealth">الأقساط المتبقية <strong className="tabular-nums">{formatMoney(plans.remainingTotal)}</strong></Link>}
            <div>صافي الشهر <Money value={stats.net}/></div>
          </div>
        </Card>
      </div>
    </section>,
    presets: <QuickPresetsCard/>,
  };

  return <div className="dashboard">
    <header className="page-heading">
      <div>
        <h1>لوحة التحكم</h1>
        <p>{new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</p>
      </div>
      <div className="page-actions">
        <Search triggerVariant="omnibar" />
        <MonthNav month={month} onChange={setMonth}/>
        {picker}
        <PageTools/>
      </div>
    </header>
    {warning && <p role="status">تعذّر حفظ ترتيب اللوحة. سيظل الترتيب متاحًا حتى إغلاق الصفحة.</p>}
    <BalancePanel month={month}/>
    <div className="dashboard-content">
      <BackupReminder/>
      {tickerAssets.length > 0 && (
        <div className="ticker-strip" aria-label="أسعار الذهب والعملات المسجلة">
          {tickerAssets.map((t) => (
            <Link key={t.label} to="/wealth" className="ticker-pill">
              <i className={t.icon} aria-hidden="true" />
              <span>{t.label}</span>
              <strong className="tabular-nums">{formatMoney(t.price)}</strong>
            </Link>
          ))}
        </div>
      )}
      {insights.length > 0 && (
        <section className="insights-row" aria-label="تنبيهات ذكية">
          {insights.map((ins) => (
            <Link key={ins.id} to={ins.to || "/cashflow"} className={`insight-chip ${ins.tone}`}>
              <span className="ledger-icon"><i className={ins.icon} aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-foreground-950">{ins.title}</p>
                <p className="mt-0.5 text-[11.5px] leading-5 text-foreground-500">{ins.detail}</p>
              </div>
            </Link>
          ))}
        </section>
      )}
      {due > 0 && <Link className="due-notice" to="/recurring">
        <i aria-hidden="true" className="ri-repeat-2-line"/><span>معاملات متكررة حان موعدها ({due})</span>
        <b>مراجعة وتسجيل</b><i aria-hidden="true" className="ri-arrow-left-line"/>
      </Link>}
      {obligations.length > 0 && (
        <Card>
          <div className="dash-title mb-2.5">
            <h2>الالتزامات القادمة <span className="count">{obligations.length}</span></h2>
            <Link className="dash-link" to="/cashflow">التقويم المالي<i aria-hidden="true" className="ri-arrow-left-s-line"/></Link>
          </div>
          <div className="obligations-rail">
            {obligations.map((o) => (
              <Link key={o.id} to={o.route} className={`obligation-pill ${o.urgency}`}>
                <span className="ledger-icon" style={{ backgroundColor: `${o.color}1f`, color: o.color }}>
                  <i className={o.icon} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground-950">{o.title}</p>
                  <p className="text-[11px] text-foreground-500">
                    {o.daysLeft < 0 ? `متأخر ${Math.abs(o.daysLeft)} يوم` : o.daysLeft === 0 ? "مستحق اليوم" : `بعد ${o.daysLeft} يوم`}
                  </p>
                </div>
                <strong className="shrink-0 text-xs tabular-nums">{formatMoney(o.amount, { compact: true })}</strong>
              </Link>
            ))}
          </div>
        </Card>
      )}
      {sections.map(key => <div key={key}>{panels[key]}</div>)}
    </div>
  </div>;
}
