import { useMemo, useState } from "react";
import type { Debt } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import { DebtFormModal, DebtPaymentModal } from "@/pages/debts/components/DebtModals";
import { debtPaid, debtRemaining, debtsTotals } from "@/lib/selectors";
import { formatDate, formatMoney, relativeDay } from "@/lib/format";

type Tab = "lent" | "borrowed";

export default function DebtsPage() {
  const { debts, accounts, deleteDebt } = useFinance();
  const [tab, setTab] = useState<Tab>("lent");
  const [formOpen, setFormOpen] = useState(false);
  const [paying, setPaying] = useState<Debt | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Debt | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const totals = useMemo(() => debtsTotals(debts), [debts]);
  const list = debts.filter((debt) => debt.direction === tab);
  const accountName = (id: string) => accounts.find((account) => account.id === id)?.name || "—";
  const net = totals.lentOutstanding - totals.borrowedOutstanding;

  return (
    <>
      <PageHeader
        title="الديون"
        subtitle="تابع الأموال التي لك والأموال التي عليك، وسجّل السداد الجزئي أو الكامل."
        actions={
          <Button icon="ri-add-line" onClick={() => setFormOpen(true)}>
            إضافة دين
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="flex items-center gap-1.5 text-xs text-foreground-500">
            <i className="ri-arrow-down-line text-income" aria-hidden="true" />
            أموال لي عند الآخرين
          </p>
          <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-income">{formatMoney(totals.lentOutstanding)}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="flex items-center gap-1.5 text-xs text-foreground-500">
            <i className="ri-arrow-up-line text-expense" aria-hidden="true" />
            أموال عليّ للآخرين
          </p>
          <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-expense">{formatMoney(totals.borrowedOutstanding)}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">الصافي</p>
          <p className={`mt-2 font-heading text-xl font-semibold tabular-nums ${net >= 0 ? "text-foreground-950" : "text-expense"}`}>
            {formatMoney(net)}
          </p>
        </div>
      </div>

      <div className="mb-4 flex w-full gap-1 rounded-xl bg-background-200/60 p-1 sm:w-fit">
        <button
          type="button"
          onClick={() => setTab("lent")}
          className={`flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:flex-none ${
            tab === "lent" ? "bg-background-50 text-foreground-950 shadow-sm" : "text-foreground-600"
          }`}
        >
          لي عند الآخرين ({debts.filter((debt) => debt.direction === "lent").length})
        </button>
        <button
          type="button"
          onClick={() => setTab("borrowed")}
          className={`flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:flex-none ${
            tab === "borrowed" ? "bg-background-50 text-foreground-950 shadow-sm" : "text-foreground-600"
          }`}
        >
          عليّ للآخرين ({debts.filter((debt) => debt.direction === "borrowed").length})
        </button>
      </div>

      {list.length ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {list.map((debt) => {
            const paid = debtPaid(debt);
            const remaining = debtRemaining(debt);
            const ratio = debt.amount ? paid / debt.amount : 0;
            const overdue = debt.dueDate && remaining > 0 && new Date(debt.dueDate).getTime() < Date.now();
            const isOpen = expanded === debt.id;
            return (
              <Card key={debt.id} className="relative">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        debt.direction === "lent" ? "bg-income-soft text-income" : "bg-expense-soft text-expense"
                      }`}
                    >
                      <i
                        className={`${debt.direction === "lent" ? "ri-user-received-line" : "ri-user-shared-line"} text-lg`}
                        aria-hidden="true"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-semibold text-foreground-950">{debt.person}</p>
                      <p className="text-[11px] text-foreground-500">
                        {debt.direction === "lent" ? "أقرضته" : "اقترضت منه"} · {formatDate(debt.date)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {remaining > 0 ? (
                      <Button size="sm" variant="secondary" icon="ri-hand-coin-line" onClick={() => setPaying(debt)}>
                        سداد
                      </Button>
                    ) : (
                      <span className="rounded-full bg-income-soft px-2 py-1 text-[10px] font-medium text-income">مسدد بالكامل</span>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDelete(debt)}
                      aria-label="حذف الدين"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense"
                    >
                      <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-background-100 p-2">
                    <p className="text-[10px] text-foreground-500">المبلغ</p>
                    <p className="mt-0.5 text-xs font-semibold tabular-nums text-foreground-950">
                      {formatMoney(debt.amount, { currency: false })}
                    </p>
                  </div>
                  <div className="rounded-lg bg-background-100 p-2">
                    <p className="text-[10px] text-foreground-500">تم سداده</p>
                    <p className="mt-0.5 text-xs font-semibold tabular-nums text-income">{formatMoney(paid, { currency: false })}</p>
                  </div>
                  <div className="rounded-lg bg-background-100 p-2">
                    <p className="text-[10px] text-foreground-500">المتبقي</p>
                    <p className={`mt-0.5 text-xs font-semibold tabular-nums ${remaining > 0 ? "text-expense" : "text-income"}`}>
                      {formatMoney(remaining, { currency: false })}
                    </p>
                  </div>
                </div>

                <div className="mt-3">
                  <Progress value={paid} max={debt.amount || 1} color={remaining > 0 ? "#c48b2c" : "#2f8f6b"} />
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-foreground-500">
                    <span>{Math.round(ratio * 100)}% تم سداده</span>
                    {debt.dueDate ? (
                      <span className={overdue ? "font-medium text-expense" : ""}>
                        <i className="ri-calendar-line me-1" aria-hidden="true" />
                        الاستحقاق {formatDate(debt.dueDate)}
                        {overdue ? " · متأخر" : ""}
                      </span>
                    ) : (
                      <span>بدون تاريخ استحقاق</span>
                    )}
                  </div>
                </div>

                {debt.note ? <p className="mt-2 rounded-lg bg-background-100 px-2.5 py-2 text-[11px] text-foreground-600">{debt.note}</p> : null}

                {debt.payments.length ? (
                  <div className="mt-3 border-t border-background-100 pt-2">
                    <button
                      type="button"
                      onClick={() => setExpanded(isOpen ? null : debt.id)}
                      className="flex w-full cursor-pointer items-center justify-between text-[11px] font-medium text-foreground-600"
                    >
                      سجل السداد ({debt.payments.length})
                      <i className={isOpen ? "ri-arrow-up-s-line text-base" : "ri-arrow-down-s-line text-base"} aria-hidden="true" />
                    </button>
                    {isOpen ? (
                      <ul className="mt-2 space-y-1.5">
                        {debt.payments.map((payment) => (
                          <li key={payment.id} className="flex items-center justify-between gap-2 rounded-lg bg-background-100 px-2.5 py-1.5 text-[11px]">
                            <span className="text-foreground-500">
                              {formatDate(payment.date)} · {accountName(payment.accountId)}
                            </span>
                            <span className="font-semibold tabular-nums text-foreground-950">{formatMoney(payment.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="ri-hand-coin-line"
          title={tab === "lent" ? "لا توجد أموال لك عند الآخرين" : "لا توجد أموال عليك للآخرين"}
          description={
            tab === "lent"
              ? "سجّل أي مبلغ أقرضته لشخص لتتابع استرداده."
              : "سجّل أي مبلغ اقترضته لتعرف المتبقي عليك بدقة."
          }
          action={
            <Button icon="ri-add-line" onClick={() => setFormOpen(true)}>
              إضافة دين
            </Button>
          }
        />
      )}

      <p className="mt-4 rounded-xl bg-background-200/50 px-3 py-2.5 text-[11px] leading-5 text-foreground-600">
        <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
        عند سداد دين عليك، يُخصم المبلغ من رصيد الحساب المختار ومن صافي الشهر (طالما خيار «احتساب ضمن مصروفات الشهر» مفعّلًا).
        {debts.length ? ` آخر حركة: ${relativeDay(debts[0].createdAt)}.` : ""}
      </p>

      <DebtFormModal open={formOpen} onClose={() => setFormOpen(false)} defaultDirection={tab} />
      <DebtPaymentModal open={Boolean(paying)} onClose={() => setPaying(null)} debt={paying} />

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="حذف سجل الدين"
        description="سيتم حذف الدين وكل حركات السداد المرتبطة به، وسيعود أثرها على الأرصدة تلقائيًا."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              إلغاء
            </Button>
            <Button
              variant="danger"
              icon="ri-delete-bin-line"
              onClick={() => {
                if (pendingDelete) deleteDebt(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              حذف نهائي
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm text-foreground-700">
          {pendingDelete?.person} · {formatMoney(pendingDelete?.amount || 0)}
        </p>
      </Modal>
    </>
  );
}