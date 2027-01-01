import { useMemo, useState } from "react";
import type { Debt } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import { DebtFormModal, DebtPaymentModal } from "@/pages/debts/components/DebtModals";
import { debtPaid, debtRemaining, debtsTotals } from "@/lib/selectors";
import { formatDate, formatMoney, relativeDay } from "@/lib/format";
import { formatDebtWhatsAppSummary } from "@/lib/insights";

type Tab = "lent" | "borrowed";

function daysUntilDue(iso?: string): number | null {
  if (!iso) return null;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((target - startToday) / 86400000);
}

export default function DebtsPage() {
  const { debts, accounts, deleteDebt } = useFinance();
  const [tab, setTab] = useState<Tab>("lent");
  const [formOpen, setFormOpen] = useState(false);
  const [paying, setPaying] = useState<Debt | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Debt | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const totals = useMemo(() => debtsTotals(debts), [debts]);
  const list = debts.filter((debt) => debt.direction === tab);
  const accountName = (id: string) => accounts.find((account) => account.id === id)?.name || "—";
  const net = totals.lentOutstanding - totals.borrowedOutstanding;

  // Net summary per person when someone has multiple active debts
  const personNetMap = useMemo(() => {
    const map = new Map<string, { count: number; net: number }>();
    for (const d of debts) {
      const rem = debtRemaining(d);
      if (rem <= 0) continue;
      const key = d.person.trim();
      const prev = map.get(key) ?? { count: 0, net: 0 };
      prev.count++;
      prev.net += d.direction === "lent" ? rem : -rem;
      map.set(key, prev);
    }
    return map;
  }, [debts]);

  const copySummary = async (debt: Debt, paid: number, remaining: number) => {
    const text = formatDebtWhatsAppSummary(debt, paid, remaining);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(debt.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === debt.id ? null : cur)), 2500);
    } catch {
      window.prompt("انسخ ملخص الحساب:", text);
    }
  };

  return (
    <>
      <PageHeader
        title="الديون"
        subtitle="تابع الأموال التي لك وعليك مع عداد الاستحقاق ونسخ كشف الحساب للواتساب بضغطة."
        actions={
          <Button icon="ri-add-line" onClick={() => setFormOpen(true)}>
            إضافة دين
          </Button>
        }
      />

      <section className="section-stats triple mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="أموال لي عند الآخرين" value={formatMoney(totals.lentOutstanding)} tone="income" icon="ri-arrow-left-down-line" />
        <StatCard label="أموال عليّ للآخرين" value={formatMoney(totals.borrowedOutstanding)} tone="expense" icon="ri-arrow-right-up-line" />
        <StatCard label="الصافي" value={formatMoney(net)} tone="primary" icon="ri-scales-3-line" />
      </section>

      <div className="section-tabs mb-4 flex w-full gap-1 rounded-xl p-1 sm:w-fit">
        <button type="button" aria-pressed={tab === "lent"} onClick={() => setTab("lent")} className="flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium sm:flex-none">
          لي عند الآخرين ({debts.filter((debt) => debt.direction === "lent").length})
        </button>
        <button type="button" aria-pressed={tab === "borrowed"} onClick={() => setTab("borrowed")} className="flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium sm:flex-none">
          عليّ للآخرين ({debts.filter((debt) => debt.direction === "borrowed").length})
        </button>
      </div>

      {list.length ? (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {list.map((debt) => {
            const paid = debtPaid(debt);
            const remaining = debtRemaining(debt);
            const ratio = debt.amount ? paid / debt.amount : 0;
            const dLeft = daysUntilDue(debt.dueDate);
            const overdue = dLeft !== null && remaining > 0 && dLeft < 0;
            const isOpen = expanded === debt.id;
            const personSummary = personNetMap.get(debt.person.trim());
            const initial = debt.person.trim().charAt(0) || "؟";

            return (
              <Card key={debt.id} className="relative">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-heading text-base font-extrabold ${
                        debt.direction === "lent" ? "bg-income-soft text-income" : "bg-expense-soft text-expense"
                      }`}
                    >
                      {initial}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-bold text-foreground-950">{debt.person}</p>
                      <p className="text-[11px] text-foreground-500">
                        {debt.direction === "lent" ? "أقرضته" : "اقترضت منه"} · {formatDate(debt.date)}
                      </p>
                      {personSummary && personSummary.count > 1 && (
                        <p className="mt-0.5 text-[10.5px] font-medium text-primary-700 tabular-nums">
                          صافي كل تعاملاتك معه ({personSummary.count}): {personSummary.net >= 0 ? "لك " : "عليك "}{formatMoney(Math.abs(personSummary.net))}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {remaining > 0 ? (
                      <Button size="sm" variant="secondary" icon="ri-hand-coin-line" onClick={() => setPaying(debt)}>
                        سداد
                      </Button>
                    ) : (
                      <span className="rounded-full bg-income-soft px-2.5 py-1 text-[10px] font-semibold text-income">مسدد بالكامل</span>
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
                  <div className="rounded-xl bg-background-100 p-2">
                    <p className="text-[10px] text-foreground-500">المبلغ</p>
                    <p className="mt-0.5 text-xs font-bold tabular-nums text-foreground-950">{formatMoney(debt.amount, { currency: false })}</p>
                  </div>
                  <div className="rounded-xl bg-background-100 p-2">
                    <p className="text-[10px] text-foreground-500">تم سداده</p>
                    <p className="mt-0.5 text-xs font-bold tabular-nums text-income">{formatMoney(paid, { currency: false })}</p>
                  </div>
                  <div className="rounded-xl bg-background-100 p-2">
                    <p className="text-[10px] text-foreground-500">المتبقي</p>
                    <p className={`mt-0.5 text-xs font-bold tabular-nums ${remaining > 0 ? "text-expense" : "text-income"}`}>
                      {formatMoney(remaining, { currency: false })}
                    </p>
                  </div>
                </div>

                <div className="mt-3">
                  <Progress value={paid} max={debt.amount || 1} color={remaining > 0 ? "#c9983a" : "#129a73"} heightClassName="h-2" />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {dLeft !== null && remaining > 0 ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          overdue
                            ? "bg-expense-soft text-expense"
                            : dLeft <= 5
                              ? "bg-warning-soft text-warning"
                              : "bg-background-100 text-foreground-600"
                        }`}
                      >
                        {overdue ? `متأخر ${Math.abs(dLeft)} يوم` : dLeft === 0 ? "مستحق اليوم" : `بعد ${dLeft} يوم`}
                      </span>
                    ) : (
                      <span className="text-foreground-400">{Math.round(ratio * 100)}% مسدد</span>
                    )}

                    <button
                      type="button"
                      onClick={() => void copySummary(debt, paid, remaining)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary-300 bg-primary-50 px-3 py-1 text-[11px] font-semibold text-primary-700 transition-colors hover:bg-primary-100"
                    >
                      <i className={copiedId === debt.id ? "ri-check-line" : "ri-whatsapp-line"} aria-hidden="true" />
                      {copiedId === debt.id ? "تم النسخ ✓" : "نسخ ملخص واتساب"}
                    </button>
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
          description={tab === "lent" ? "سجّل أي مبلغ أقرضته لشخص لتتابع استرداده." : "سجّل أي مبلغ اقترضته لتعرف المتبقي عليك بدقة."}
          action={<Button icon="ri-add-line" onClick={() => setFormOpen(true)}>إضافة دين</Button>}
        />
      )}

      <p className="mt-4 rounded-xl bg-background-200/50 px-3 py-2.5 text-[11px] leading-5 text-foreground-600">
        <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
        عند سداد دين عليك، يُخصم المبلغ من رصيد الحساب المختار ومن صافي الشهر.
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
            <Button variant="outline" onClick={() => setPendingDelete(null)}>إلغاء</Button>
            <Button variant="danger" icon="ri-delete-bin-line" onClick={() => { if (pendingDelete) deleteDebt(pendingDelete.id); setPendingDelete(null); }}>
              حذف نهائي
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm text-foreground-700">
          {pendingDelete?.person} · <span className="tabular-nums">{formatMoney(pendingDelete?.amount || 0)}</span>
        </p>
      </Modal>
    </>
  );
}
