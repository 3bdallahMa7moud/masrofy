import { useMemo, useState } from "react";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import MonthNav from "@/components/ui/MonthNav";
import Progress from "@/components/ui/Progress";
import Modal from "@/components/ui/Modal";
import { addMonths, currentMonthKey, formatDate, formatMoney, monthLabel } from "@/lib/format";
import { monthStats } from "@/lib/selectors";

function usageColor(ratio: number): string {
  if (ratio > 1) return "#c9544f";
  if (ratio >= 0.8) return "#c48b2c";
  return "#2f8f6b";
}

export default function BudgetsPage() {
  const { data, categories, transactions, getBudget, setBudgetTotal, setCategoryBudget, closeMonth, reopenMonth } =
    useFinance();
  const [month, setMonth] = useState(currentMonthKey());
  const [confirmClose, setConfirmClose] = useState(false);
  const [notice, setNotice] = useState("");

  const budget = getBudget(month);
  const stats = useMemo(() => monthStats(transactions, month), [transactions, month]);
  const closure = data.closures[month];
  const prevBudget = data.budgets[addMonths(month, -1)];

  const totalRatio = budget.total ? stats.expense / budget.total : 0;
  const remaining = budget.total ? budget.total - stats.expense : 0;

  const spentFor = (categoryId: string) => stats.byCategory[categoryId] || 0;

  const overBudget = categories.filter((category) => {
    const limit = budget.categories[category.id];
    return limit ? spentFor(category.id) > limit : false;
  });

  const nearLimit = categories.filter((category) => {
    const limit = budget.categories[category.id];
    if (!limit) return false;
    const used = spentFor(category.id);
    return used / limit >= 0.8 && used <= limit;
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

  return (
    <>
      <PageHeader
        title="الميزانية الشهرية"
        subtitle="حدّد سقف مصروفاتك لكل شهر وتابع كم تبقّى لك قبل نهاية الشهر."
        actions={<MonthNav month={month} onChange={setMonth} />}
      />

      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2 text-xs text-primary-800 dark:bg-primary-50 dark:text-primary-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="إغلاق" className="cursor-pointer">
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={`ميزانية ${monthLabel(month)}`}
            subtitle="الميزانية الإجمالية لكل مصروفات الشهر"
            icon="ri-wallet-line"
            action={
              <button
                type="button"
                onClick={copyPrevious}
                className="cursor-pointer whitespace-nowrap rounded-lg bg-background-100 px-2.5 py-1.5 text-[11px] font-medium text-foreground-700 transition-colors hover:bg-background-200"
              >
                نسخ ميزانية الشهر السابق
              </button>
            }
          />

          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <label className="flex-1">
              <span className="mb-1.5 block text-xs font-medium text-foreground-700">الميزانية الكلية (ج.م)</span>
              <input
                type="number"
                min="0"
                step="50"
                value={budget.total ?? ""}
                onChange={(event) => setBudgetTotal(month, event.target.value ? Number(event.target.value) : null)}
                placeholder="مثال: 8000"
                className="w-full box-border rounded-xl border border-background-300 bg-background-50 px-3.5 py-2.5 font-heading text-lg font-semibold tabular-nums text-foreground-950 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              />
            </label>
            <div className="flex gap-3">
              <div className="rounded-xl bg-expense-soft px-3 py-2">
                <p className="text-[10px] text-foreground-600">المستخدم</p>
                <p className="font-heading text-sm font-semibold tabular-nums text-expense">{formatMoney(stats.expense)}</p>
              </div>
              <div className="rounded-xl bg-income-soft px-3 py-2">
                <p className="text-[10px] text-foreground-600">المتبقي</p>
                <p className={`font-heading text-sm font-semibold tabular-nums ${remaining < 0 ? "text-expense" : "text-income"}`}>
                  {formatMoney(remaining)}
                </p>
              </div>
            </div>
          </div>

          {budget.total ? (
            <div className="mt-4">
              <Progress value={stats.expense} max={budget.total} color={usageColor(totalRatio)} heightClassName="h-3" />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-foreground-500">{Math.round(totalRatio * 100)}% من الميزانية مستخدم</span>
                {totalRatio > 1 ? (
                  <span className="font-medium text-expense">
                    تجاوزت الميزانية بـ {formatMoney(stats.expense - budget.total)}
                  </span>
                ) : totalRatio >= 0.8 ? (
                  <span className="font-medium text-warning">اقتربت من الحد الأقصى، انتبه لمصروفاتك</span>
                ) : (
                  <span className="font-medium text-income">أنت داخل الحد المسموح</span>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-4 rounded-xl bg-background-100 px-3 py-2.5 text-[11px] leading-5 text-foreground-500">
              <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
              لم تحدد ميزانية إجمالية بعد. اكتب المبلغ بالأعلى وسيتم حفظه تلقائيًا.
            </p>
          )}

          {overBudget.length || nearLimit.length ? (
            <div className="mt-4 space-y-2">
              {overBudget.map((category) => (
                <div key={category.id} className="flex items-center gap-2 rounded-lg bg-expense-soft px-3 py-2 text-[11px] text-expense">
                  <i className="ri-alert-line" aria-hidden="true" />
                  تجاوزت ميزانية «{category.name}» بـ {formatMoney(spentFor(category.id) - (budget.categories[category.id] || 0))}
                </div>
              ))}
              {nearLimit.map((category) => (
                <div key={category.id} className="flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-[11px] text-warning">
                  <i className="ri-error-warning-line" aria-hidden="true" />
                  اقتربت من حد «{category.name}» — متبقي {formatMoney((budget.categories[category.id] || 0) - spentFor(category.id))}
                </div>
              ))}
            </div>
          ) : null}
        </Card>

        <Card>
          <CardHeader title="ملخص وإغلاق الشهر" subtitle="راجع الشهر ثم أغلقه" icon="ri-lock-line" />
          {closure ? (
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-[11px] font-medium text-primary-800 dark:bg-primary-50 dark:text-primary-800">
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
                  <span className={`font-semibold tabular-nums ${closure.net >= 0 ? "text-income" : "text-expense"}`}>
                    {formatMoney(closure.net)}
                  </span>
                </div>
                <p className="text-[10px] text-foreground-400">تم الإغلاق في {formatDate(closure.closedAt, true)}</p>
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
                  <span className={`font-semibold tabular-nums ${stats.net >= 0 ? "text-income" : "text-expense"}`}>
                    {formatMoney(stats.net)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-foreground-600">عدد المعاملات</span>
                  <span className="font-semibold tabular-nums text-foreground-950">{stats.count}</span>
                </div>
              </div>
              <p className="text-[11px] leading-5 text-foreground-500">
                إغلاق الشهر يحفظ ملخصًا نهائيًا له ولا يمنع إضافة معاملات جديدة لاحقًا.
              </p>
              <Button icon="ri-lock-line" block onClick={() => setConfirmClose(true)}>
                مراجعة وإغلاق الشهر
              </Button>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="ميزانية كل تصنيف"
          subtitle="حدد سقفًا لكل تصنيف لتعرف أين تذهب أموالك"
          icon="ri-list-check-2"
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {categories.map((category) => {
            const limit = budget.categories[category.id];
            const used = spentFor(category.id);
            const ratio = limit ? used / limit : 0;
            return (
              <div key={category.id} className="rounded-xl border border-background-200 bg-background-50 p-3">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${category.color}1f`, color: category.color }}
                  >
                    <i className={`${category.icon} text-sm`} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground-900">{category.name}</span>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={limit ?? ""}
                    onChange={(event) =>
                      setCategoryBudget(month, category.id, event.target.value ? Number(event.target.value) : null)
                    }
                    placeholder="بدون حد"
                    aria-label={`ميزانية ${category.name}`}
                    className="w-24 box-border rounded-lg border border-background-300 bg-background-50 px-2 py-1.5 text-end text-xs tabular-nums text-foreground-950 focus:border-primary-500 focus:outline-none"
                  />
                </div>
                <div className="mt-2.5">
                  <Progress value={used} max={limit || used || 1} color={limit ? usageColor(ratio) : "#8A8F98"} />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px]">
                  <span className="text-foreground-500">صرف {formatMoney(used, { currency: false })}</span>
                  {limit ? (
                    <span className={ratio > 1 ? "font-medium text-expense" : "text-foreground-500"}>
                      {ratio > 1 ? `تجاوز ${formatMoney(used - limit, { currency: false })}` : `متبقي ${formatMoney(limit - used, { currency: false })}`}
                    </span>
                  ) : (
                    <span className="text-foreground-400">لم تحدد حدًا</span>
                  )}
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
            <Button variant="outline" onClick={() => setConfirmClose(false)}>
              إلغاء
            </Button>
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