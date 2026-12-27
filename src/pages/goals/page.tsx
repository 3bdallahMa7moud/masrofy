import { useMemo, useState } from "react";
import type { Goal } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import { GoalDeleteModal, GoalFormModal, GoalMoveModal } from "@/pages/goals/components/GoalModals";
import { formatMoney } from "@/lib/format";

export default function GoalsPage() {
  const { goals } = useFinance();
  const [createOpen, setCreateOpen] = useState(false);
  const [depositGoal, setDepositGoal] = useState<Goal | null>(null);
  const [withdrawGoal, setWithdrawGoal] = useState<Goal | null>(null);
  const [deleteGoal, setDeleteGoal] = useState<Goal | null>(null);

  const totals = useMemo(() => {
    const saved = goals.reduce((sum, goal) => sum + goal.saved, 0);
    const target = goals.reduce((sum, goal) => sum + goal.target, 0);
    const completed = goals.filter((goal) => goal.saved >= goal.target && goal.target > 0).length;
    return { saved, target, completed };
  }, [goals]);

  return (
    <>
      <PageHeader
        title="أهداف الادخار"
        subtitle="كل هدف تقترب منه خطوة، ومبالغ الادخار لا تُحسب ضمن مصروفاتك."
        actions={
          <Button icon="ri-add-line" onClick={() => setCreateOpen(true)}>
            هدف جديد
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">إجمالي المدخر</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-primary-700 dark:text-primary-600">
            {formatMoney(totals.saved)}
          </p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">إجمالي المستهدف</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">{formatMoney(totals.target)}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">عدد الأهداف</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">{goals.length}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">أهداف مكتملة</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-income">{totals.completed}</p>
        </div>
      </div>

      {goals.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((goal) => {
            const remaining = Math.max(goal.target - goal.saved, 0);
            const percent = goal.target > 0 ? Math.min(100, Math.round((goal.saved / goal.target) * 100)) : 0;
            const done = remaining <= 0;
            return (
              <Card key={goal.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                      style={{ backgroundColor: `${goal.color}1f`, color: goal.color }}
                    >
                      <i className={`${goal.icon} text-xl`} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-semibold text-foreground-950">{goal.name}</p>
                      <p className="text-[11px] text-foreground-500">
                        {done ? "تم تحقيق الهدف" : `متبقي ${formatMoney(remaining)}`}
                      </p>
                    </div>
                  </div>
                  {done ? (
                    <span className="rounded-full bg-income-soft px-2 py-1 text-[10px] font-medium text-income">مكتمل</span>
                  ) : (
                    <span className="rounded-full bg-background-100 px-2 py-1 text-[10px] font-medium text-foreground-600">
                      {percent}%
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <div className="flex items-end justify-between gap-2">
                    <span className="font-heading text-lg font-semibold tabular-nums text-foreground-950">
                      {formatMoney(goal.saved)}
                    </span>
                    <span className="text-[11px] text-foreground-500">من {formatMoney(goal.target)}</span>
                  </div>
                  <div className="mt-2">
                    <Progress value={goal.saved} max={goal.target || 1} color={done ? "#2f8f6b" : goal.color} heightClassName="h-2.5" />
                  </div>
                </div>

                {goal.note ? (
                  <p className="mt-2 line-clamp-2 text-[11px] leading-5 text-foreground-500">{goal.note}</p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" icon="ri-add-line" onClick={() => setDepositGoal(goal)}>
                    إيداع
                  </Button>
                  <Button size="sm" variant="outline" icon="ri-arrow-down-line" onClick={() => setWithdrawGoal(goal)} disabled={goal.saved <= 0}>
                    سحب
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleteGoal(goal)}
                    aria-label={`حذف ${goal.name}`}
                    className="ms-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-foreground-400 transition-colors hover:bg-expense-soft hover:text-expense"
                  >
                    <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="ri-flag-2-line"
          title="لم تنشئ أي هدف ادخار بعد"
          description="أنشئ هدفًا مثل لابتوب جديد أو رحلة، وأضف إليه مبالغ شهرية بانتظام."
          action={
            <Button icon="ri-add-line" onClick={() => setCreateOpen(true)}>
              إنشاء هدف
            </Button>
          }
        />
      )}

      <p className="mt-4 rounded-xl bg-background-200/50 px-3 py-2.5 text-[11px] leading-5 text-foreground-600">
        <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
        عندما تضيف مبلغًا إلى هدف ادخار، يُخصم من الحساب الذي تختاره ولا يُحسب مصروفًا في الشهر، ويزيد إجمالي أموالك بقيمته.
      </p>

      <GoalFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <GoalMoveModal open={Boolean(depositGoal)} onClose={() => setDepositGoal(null)} goal={depositGoal} mode="deposit" />
      <GoalMoveModal open={Boolean(withdrawGoal)} onClose={() => setWithdrawGoal(null)} goal={withdrawGoal} mode="withdraw" />
      <GoalDeleteModal open={Boolean(deleteGoal)} onClose={() => setDeleteGoal(null)} goal={deleteGoal} />
    </>
  );
}