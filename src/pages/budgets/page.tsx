import { validMonth } from "@/lib/format";
import { useSearchParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import MonthNav from "@/components/ui/MonthNav";
import Progress from "@/components/ui/Progress";
import Modal from "@/components/ui/Modal";
import { addMonths, currentMonthKey, formatDate, formatMoney, monthLabel } from "@/lib/format";
import { cycleStats, suggestSmartBudget } from "@/lib/insights";

function usageColor(ratio: number, pacePct: number): string {
  if (ratio > 1) return "#d95b43";
  if (ratio >= 0.85 || ratio * 100 > pacePct + 14) return "#d4933e";
  return "#129a73";
}

export default function BudgetsPage() {
  const { data, categories, transactions, getBudget, setBudgetTotal, setCategoryBudget, closeMonth, reopenMonth } =
    useFinance();
  const [params] = useSearchParams();
  const selected = params.get("month") ?? "";
  const [month, setMonth] = useState(validMonth(selected) ? selected : currentMonthKey());
  const [confirmClose, setConfirmClose] = useState(false);
  const [notice, setNotice] = useState("");

  const cycleStartDay = data.settings.cycleStartDay || 1;
  const budget = getBudget(month);
  const stats = useMemo(() => cycleStats(transactions, month, cycleStartDay), [transactions, month, cycleStartDay]);
  const closure = data.closures[month];
  const prevBudget = data.budgets[addMonths(month, -1)];

  const totalRatio = budget.total ? stats.expense / budget.total : 0;
  const pctUsed = budget.total ? Math.round(totalRatio * 100) : 0;
  const remaining = budget.total ? budget.total - stats.expense : 0;
  const pacePct = stats.cycle.daysTotal > 0 ? Math.min(100, Math.round((stats.cycle.daysElapsed / stats.cycle.daysTotal) * 100)) : 0;

  const spentFor = (categoryId: string) => stats.byCategory[categoryId] || 0;

  const overBudget = categories.filter((category) => {
    const limit = budget.categories[category.id];
    return limit ? spentFor(category.id) > limit : false;
  });

  const copyPrevious = () => {
    if (!prevBudget) {
      setNotice("لا توجد ميزانية محفوظة للشهر السابق.");
      return;
    }
    setBudgetTotal(month, prevBudget.total);
    categories.forEach((category) => {
      setCategoryBudget(month, category.id, prevBudget.categories[category.id] || null);
    });
    setNotice(`تم نسخ ميزانية ${monthLabel(addMonths(month, -1))} إلى هذا الشهر.`);
  };

  const applySmartSuggestion = () => {
    const suggestion = suggestSmartBudget(transactions, categories, month);
    if (!suggestion.monthsUsed || !suggestion.total) {
      setNotice("سجّل مصروفات لشهر سابق على الأقل ليتمكن النظام من اقتراح ميزانية تلقائية.");
      return;
    }
    setBudgetTotal(month, suggestion.total);
    categories.forEach((cat) => {
      setCategoryBudget(month, cat.id, suggestion.categories[cat.id] ?? null);
    });
    setNotice(`تم تطبيق ميزانية مقترحة (${formatMoney(suggestion.total)}) بناءً على متوسط آخر ${suggestion.monthsUsed} شهور.`);
  };

  // Radial gauge math
  const r = 52;
  const circ = 2 * Math.PI * r;
  const clampedPct = Math.min(100, Math.max(0, pctUsed));
  const dashOffset = circ - (circ * clampedPct) / 100;
  const gaugeStroke = totalRatio > 1 ? "#ff8a75" : totalRatio >= 0.85 ? "#f3d284" : "#36d3a3";

  return (
    <>
      <PageHeader
        title="الميزانية الشهرية"
        subtitle={stats.cycle.isCustom ? `دورة الراتب المخصّصة: ${stats.cycle.label}` : "حدّد سقف مصروفاتك وتابع وتيرة صرفك مقابل أيام الشهر."}
        actions={
          <>
            <Button variant="outline" icon="ri-sparkling-2-line" onClick={applySmartSuggestion}>
              اقتراح تلقائي
            </Button>
            <MonthNav month={month} onChange={setMonth} />
          </>
        }
      />

      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2 text-xs text-primary-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="إغلاق" className="cursor-pointer">
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Hero Radial Budget Card */}
        <section className="budget-hero lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#dff9ee]">
                <i className="ri-calendar-check-line text-[#f3d284]" aria-hidden="true" />
                {stats.cycle.isCustom ? stats.cycle.label : monthLabel(month)}
                {stats.cycle.daysElapsed > 0 ? ` · اليوم ${stats.cycle.daysElapsed} من ${stats.cycle.daysTotal}` : ""}
              </span>
              <h2 className="mt-2 font-heading text-xl font-bold">
                {budget.total
                  ? totalRatio > 1
                    ? "تجاوزت السقف المحدد"
                    : pctUsed > pacePct + 12
                      ? "وتيرة الصرف أسرع من الشهر"
                      : "داخل المسار الآمن"
                  : "حدّد سقف الميزانية الكلي"}
              </h2>
            </div>
            <button
              type="button"
              onClick={copyPrevious}
              className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              نسخ الشهر السابق
            </button>
          </div>

          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            {/* Radial Gauge */}
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="11" />
                <circle
                  cx="64"
                  cy="64"
                  r={r}
                  fill="none"
                  stroke={gaugeStroke}
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <strong className="font-heading text-2xl font-extrabold tabular-nums">{budget.total ? `${pctUsed}%` : "—"}</strong>
                <span className="text-[10.5px] text-[#c7eee0]">مستخدم</span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
                  <p className="text-[11px] text-[#cdeee2]">المصروف</p>
                  <p className="mt-1 font-heading text-sm font-bold tabular-nums sm:text-base">{formatMoney(stats.expense)}</p>
                </div>
                <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
                  <p className="text-[11px] text-[#cdeee2]">المتبقي</p>
                  <p className={`mt-1 font-heading text-sm font-bold tabular-nums sm:text-base ${remaining < 0 ? "text-[#ffd0c7]" : "text-[#8ce7c6]"}`}>
                    {budget.total ? formatMoney(remaining) : "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
                  <label className="block">
                    <span className="text-[11px] text-[#cdeee2]">السقف (ج.م)</span>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={budget.total ?? ""}
                      onChange={(event) => setBudgetTotal(month, event.target.value ? Number(event.target.value) : null)}
                      placeholder="8000"
                      aria-label="الميزانية الكلية"
                      className="mt-0.5 w-full bg-transparent font-heading text-sm font-bold tabular-nums text-white placeholder:text-white/40 focus:outline-none sm:text-base"
                    />
                  </label>
                </div>
              </div>

              {overBudget.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {overBudget.map((cat) => (
                    <span key={cat.id} className="inline-flex items-center gap-1 rounded-full bg-[#d95b43]/30 px-2.5 py-0.5 text-[#ffe1db]">
                      <i className="ri-alert-line" aria-hidden="true" />
                      تجاوز {cat.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Month Closure Card */}
        <Card>
          <CardHeader title="إغلاق الشهر" subtitle="احفظ ملخصاً نهائياً للفترة" icon="ri-lock-line" />
          {closure ? (
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-[11px] font-semibold text-primary-800">
                <i className="ri-lock-2-line" aria-hidden="true" />
                شهر مغلق
              </span>
              <div className="space-y-2 rounded-xl border border-background-200 bg-background-100 p-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-foreground-600">الدخل</span>
                  <span className="font-semibold tabular-nums text-income">{formatMoney(closure.income)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-foreground-600">المصروفات</span>
                  <span className="font-semibold tabular-nums text-expense">{formatMoney(closure.expense)}</span>
                </div>
                <div className="flex justify-between gap-2 border-t border-background-200 pt-2">
                  <span className="text-foreground-600">الصافي</span>
                  <span className={`font-semibold tabular-nums ${closure.net >= 0 ? "text-income" : "text-expense"}`}>{formatMoney(closure.net)}</span>
                </div>
                <p className="text-[10px] text-foreground-400">أُغلق في {formatDate(closure.closedAt, true)}</p>
              </div>
              <Button variant="outline" icon="ri-lock-unlock-line" block onClick={() => reopenMonth(month)}>
                إعادة فتح الشهر
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2 rounded-xl border border-background-200 bg-background-100 p-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-foreground-600">الدخل</span>
                  <span className="font-semibold tabular-nums text-income">{formatMoney(stats.income)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-foreground-600">المصروفات</span>
                  <span className="font-semibold tabular-nums text-expense">{formatMoney(stats.expense)}</span>
                </div>
                <div className="flex justify-between gap-2 border-t border-background-200 pt-2">
                  <span className="text-foreground-600">الصافي</span>
                  <span className={`font-semibold tabular-nums ${stats.net >= 0 ? "text-income" : "text-expense"}`}>{formatMoney(stats.net)}</span>
                </div>
              </div>
              <Button icon="ri-lock-line" block onClick={() => setConfirmClose(true)}>
                مراجعة وإغلاق الشهر
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Category Budgets with Pace Markers */}
      <Card className="mt-4">
        <CardHeader
          title="ميزانية التصنيفات ومؤشر الوتيرة"
          subtitle={stats.cycle.daysElapsed > 0 ? `الخط الرأسي يشير إلى اليوم ${stats.cycle.daysElapsed} من الدورة (${pacePct}%)` : "حدد سقفاً لكل تصنيف"}
          icon="ri-list-check-2"
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {categories.map((category) => {
            const limit = budget.categories[category.id];
            const used = spentFor(category.id);
            const ratio = limit ? used / limit : 0;
            const barColor = limit ? usageColor(ratio, pacePct) : "#8A8F98";
            return (
              <div key={category.id} className="rounded-2xl border border-background-200 bg-background-50 p-3.5 transition-colors hover:border-primary-300">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${category.color}1f`, color: category.color }}
                  >
                    <i className={`${category.icon} text-base`} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-foreground-950">{category.name}</p>
                    <p className="text-[11px] tabular-nums text-foreground-500">
                      صرف {formatMoney(used, { currency: false })} {limit ? `من ${formatMoney(limit)}` : ""}
                    </p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={limit ?? ""}
                    onChange={(event) =>
                      setCategoryBudget(month, category.id, event.target.value ? Number(event.target.value) : null)
                    }
                    placeholder="سقف"
                    aria-label={`ميزانية ${category.name}`}
                    className="w-24 box-border rounded-xl border border-background-300 bg-background-100 px-2.5 py-1.5 text-end text-xs font-semibold tabular-nums text-foreground-950 focus:border-primary-500 focus:bg-background-50 focus:outline-none"
                  />
                </div>
                <div className="pace-bar-wrap mt-3">
                  <Progress value={used} max={limit || used || 1} color={barColor} heightClassName="h-2.5" />
                  {limit && stats.cycle.daysElapsed > 0 && stats.cycle.daysElapsed < stats.cycle.daysTotal && (
                    <div className="pace-tick" style={{ insetInlineStart: `${pacePct}%` }}>
                      <span>اليوم {stats.cycle.daysElapsed}</span>
                    </div>
                  )}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10.5px] tabular-nums">
                  {limit ? (
                    <span className={ratio > 1 ? "font-semibold text-expense" : ratio * 100 > pacePct + 14 ? "font-medium text-warning" : "text-income"}>
                      {ratio > 1
                        ? `تجاوز ${formatMoney(used - limit)}`
                        : `متبقي ${formatMoney(limit - used)}`}
                    </span>
                  ) : (
                    <span className="text-foreground-400">لم تحدد حدًا</span>
                  )}
                  {limit && <span className="font-semibold text-foreground-600">{Math.round(ratio * 100)}%</span>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Modal
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        title={`إغلاق شهر ${monthLabel(month)}`}
        description="سيتم حفظ ملخص نهائي للشهر (الدخل والمصروفات والصافي) في سجلك."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmClose(false)}>إلغاء</Button>
            <Button
              icon="ri-lock-line"
              onClick={() => {
                closeMonth(month);
                setConfirmClose(false);
                setNotice(`تم إغلاق ${monthLabel(month)} وحفظ ملخصه.`);
              }}
            >
              تأكيد الإغلاق
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-income-soft p-2.5">
            <p className="text-[10px] text-foreground-600">دخل</p>
            <p className="mt-1 text-xs font-semibold tabular-nums text-income">{formatMoney(stats.income, { currency: false })}</p>
          </div>
          <div className="rounded-xl bg-expense-soft p-2.5">
            <p className="text-[10px] text-foreground-600">مصروف</p>
            <p className="mt-1 text-xs font-semibold tabular-nums text-expense">{formatMoney(stats.expense, { currency: false })}</p>
          </div>
          <div className="rounded-xl bg-background-200 p-2.5">
            <p className="text-[10px] text-foreground-600">الصافي</p>
            <p className="mt-1 text-xs font-semibold tabular-nums text-foreground-950">{formatMoney(stats.net, { currency: false })}</p>
          </div>
        </div>
      </Modal>
    </>
  );
}
