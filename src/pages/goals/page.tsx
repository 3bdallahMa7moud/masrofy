import { useMemo, useState } from "react";
import type { Goal } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import { GoalDeleteModal, GoalFormModal, GoalMoveModal } from "@/pages/goals/components/GoalModals";
import { formatMoney } from "@/lib/format";
import { predictGoalCompletion } from "@/lib/insights";

function GoalRing({ percent, color }: { percent: number; color: string }) {
  const r = 36;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (circ * Math.min(100, Math.max(0, percent))) / 100;
  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="46" cy="46" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
        <circle
          cx="46"
          cy="46"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <strong className="font-heading text-base font-extrabold tabular-nums text-foreground-950">{percent}%</strong>
      </div>
    </div>
  );
}

const QUICK_DEPOSITS = [200, 500, 1000];

export default function GoalsPage() {
  const { goals, transactions, accounts, depositToGoal } = useFinance();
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

  const defaultAccountId = accounts[0]?.id || "";

  return (
    <>
      <PageHeader
        title="أهداف الادخار"
        subtitle="تابع تقدمك بحلقات بصرية وتوقع موعد تحقيق كل هدف مع إيداع سريع بضغطة واحدة."
        actions={
          <Button icon="ri-add-line" onClick={() => setCreateOpen(true)}>
            هدف جديد
          </Button>
        }
      />

      <section className="section-stats mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إجمالي المدخر" value={formatMoney(totals.saved)} tone="income" icon="ri-safe-2-line" />
        <StatCard label="إجمالي المستهدف" value={formatMoney(totals.target)} tone="primary" icon="ri-focus-3-line" />
        <StatCard label="عدد الأهداف" value={String(goals.length)} tone="neutral" icon="ri-flag-2-line" />
        <StatCard label="أهداف مكتملة" value={String(totals.completed)} tone="accent" icon="ri-trophy-line" />
      </section>

      {goals.length ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((goal) => {
            const remaining = Math.max(goal.target - goal.saved, 0);
            const percent = goal.target > 0 ? Math.min(100, Math.round((goal.saved / goal.target) * 100)) : 0;
            const done = remaining <= 0;
            const pred = predictGoalCompletion(goal, transactions);
            const ringColor = done ? "#129a73" : goal.color;

            return (
              <Card key={goal.id} className="flex flex-col justify-between gap-4">
                <div className="flex items-center gap-4">
                  <GoalRing percent={percent} color={ringColor} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <p className="truncate font-heading text-base font-bold text-foreground-950">{goal.name}</p>
                      <button
                        type="button"
                        onClick={() => setDeleteGoal(goal)}
                        aria-label={`حذف ${goal.name}`}
                        className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground-400 transition-colors hover:bg-expense-soft hover:text-expense"
                      >
                        <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-1 font-heading text-sm font-bold tabular-nums text-foreground-900">
                      {formatMoney(goal.saved)} <span className="font-normal text-xs text-foreground-500">/ {formatMoney(goal.target)}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {done ? (
                        <span className="rounded-full bg-income-soft px-2.5 py-0.5 text-[11px] font-semibold text-income">تم تحقيق الهدف ✓</span>
                      ) : pred.expectedLabel ? (
                        <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-700">
                          متوقع: {pred.expectedLabel}
                        </span>
                      ) : (
                        <span className="rounded-full bg-background-100 px-2.5 py-0.5 text-[11px] tabular-nums text-foreground-500">
                          متبقي {formatMoney(remaining)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {goal.note ? (
                  <p className="line-clamp-2 rounded-xl bg-background-100 px-3 py-2 text-[11px] leading-5 text-foreground-500">{goal.note}</p>
                ) : null}

                {/* Quick 1-click Deposit Pills */}
                {!done && defaultAccountId && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-foreground-500">إيداع سريع:</span>
                    {QUICK_DEPOSITS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => depositToGoal(goal.id, Math.min(amt, remaining), defaultAccountId)}
                        className="cursor-pointer rounded-full border border-background-200 bg-background-100 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-foreground-800 transition-colors hover:border-primary-400 hover:bg-primary-50 hover:text-primary-700"
                      >
                        +{amt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 border-t border-background-100 pt-3">
                  <Button size="sm" icon="ri-add-line" onClick={() => setDepositGoal(goal)}>
                    إيداع مخصص
                  </Button>
                  <Button size="sm" variant="outline" icon="ri-arrow-down-line" onClick={() => setWithdrawGoal(goal)} disabled={goal.saved <= 0}>
                    سحب
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="ri-flag-2-line"
          title="لم تنشئ أي هدف ادخار بعد"
          description="أنشئ هدفًا مثل لابتوب جديد أو صندوق طوارئ، وأضف إليه مبالغ شهرية بانتظام."
          action={
            <Button icon="ri-add-line" onClick={() => setCreateOpen(true)}>
              إنشاء هدف
            </Button>
          }
        />
      )}

      <p className="mt-4 rounded-xl bg-background-200/50 px-3 py-2.5 text-[11px] leading-5 text-foreground-600">
        <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
        عندما تضيف مبلغًا إلى هدف ادخار، يُخصم من الحساب المختار ولا يُحسب مصروفًا، ويبقى ضمن صافي ثروتك. الإيداع السريع يخصم من حسابك الافتراضي ({accounts[0]?.name || "—"}) مع إمكانية التراجع الفوري.
      </p>

      <GoalFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <GoalMoveModal open={Boolean(depositGoal)} onClose={() => setDepositGoal(null)} goal={depositGoal} mode="deposit" />
      <GoalMoveModal open={Boolean(withdrawGoal)} onClose={() => setWithdrawGoal(null)} goal={withdrawGoal} mode="withdraw" />
      <GoalDeleteModal open={Boolean(deleteGoal)} onClose={() => setDeleteGoal(null)} goal={deleteGoal} />
    </>
  );
}
