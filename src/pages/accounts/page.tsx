import { canRemoveAccount } from "@/lib/ledger";
import { type CSSProperties, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Account } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import AccountModal from "@/pages/accounts/components/AccountModal";
import { ACCOUNT_TYPES, isWallet } from "@/data/defaults";
import { formatMoney } from "@/lib/format";
import { accountTransactions } from "@/lib/selectors";

export default function AccountsPage() {
  const { data, accounts, transactions, balances, deleteAccount } = useFinance();
  const { openQuickAdd } = useQuickAdd();
  const [editor, setEditor] = useState<Account | "cash" | "wallet" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Account | null>(null);

  const total = useMemo(() => Object.values(balances).reduce((sum, value) => sum + value, 0), [balances]);
  const pendingCount = pendingDelete ? accountTransactions(transactions, pendingDelete.id).length : 0;

  return (
    <>
      <PageHeader
        title="الحسابات المالية"
        subtitle="أرصدة الكاش والمحافظ والحسابات البنكية"
        actions={
          <>
            <Button variant="outline" icon="ri-arrow-left-right-line" onClick={() => openQuickAdd("transfer")}>
              تحويل بين الحسابات
            </Button>
            <Button variant="outline" icon="ri-wallet-line" className="wallet-add" onClick={() => setEditor("wallet")}>
              إضافة محفظة
            </Button>
            <Button icon="ri-add-line" onClick={() => setEditor("cash")}>
              حساب جديد
            </Button>
          </>
        }
      />

      <section className="section-stats mb-4 grid gap-3 grid-cols-2 lg:grid-cols-4">
        <StatCard label="إجمالي الأرصدة" value={formatMoney(total)} tone="primary" icon="ri-wallet-3-line"/>
        <StatCard label="عدد الحسابات" value={String(accounts.length)} tone="neutral" icon="ri-bank-line"/>
        <StatCard label="عدد المعاملات" value={String(transactions.length)} tone="accent" icon="ri-exchange-line"/>
        <StatCard label="أعلى رصيد" value={formatMoney(accounts.length ? Math.max(...accounts.map(a => balances[a.id] || 0)) : 0)} tone="income" icon="ri-arrow-up-circle-line"/>
      </section>

      {accounts.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {accounts.map((account) => {
            const wallet = isWallet(account.type);
            const balance = balances[account.id] || 0;
            const count = accountTransactions(transactions, account.id).length;
            return (
              <Card key={account.id} className="wallet-card" style={{ "--wallet": account.color } as CSSProperties}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                      style={{ backgroundColor: `${account.color}1f`, color: account.color }}
                    >
                      <i className={`${account.icon} text-xl`} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-semibold text-foreground-950">{account.name}</p>
                      <p className="text-[11px] text-foreground-500">
                        {ACCOUNT_TYPES.find((item) => item.value === account.type)?.label || "حساب مخصص"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditor(account)}
                      aria-label={`تعديل ${account.name}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-primary-700"
                    >
                      <i className="ri-edit-line text-sm" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => canRemoveAccount(data, account.id) ? setPendingDelete(account) : window.alert("لا يمكن حذف آخر حساب أو حساب له تحويلات أو سجلات مرتبطة. راجع الديون والأهداف والأقساط والقوالب أولًا.")}
                      aria-label={`حذف ${account.name}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense"
                    >
                      <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <p className={`mt-3 font-heading text-xl font-semibold tabular-nums ${balance < 0 ? "text-expense" : "text-foreground-950"}`}>
                  <bdi dir="ltr">{formatMoney(balance,{currency:false})}</bdi> ج.م
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-foreground-500">
                  <span className="tabular-nums inline-flex items-center gap-2"><span className="wallet-card-chip" aria-hidden="true" />رصيد افتتاحي {formatMoney(account.openingBalance, { currency: false })}</span>
                  <span>{count} معاملة</span>
                </div>

                <div className={wallet ? "wallet-actions wallet-actions-grid" : "wallet-actions"}>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={wallet ? "ri-bank-card-line" : "ri-add-line"}
                    onClick={() => openQuickAdd("expense", null, account.id)}
                  >
                    {wallet ? "دفع" : "مصروف"}
                  </Button>
                  {wallet && (
                    <Button
                      size="sm"
                      variant="outline"
                      icon="ri-arrow-left-right-line"
                      onClick={() => openQuickAdd("transfer", null, account.id)}
                    >
                      تحويل
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    icon="ri-arrow-down-line"
                    onClick={() => openQuickAdd("income", null, account.id)}
                  >
                    {wallet ? "إضافة دخل" : "دخل"}
                  </Button>
                  <Link
                    to={`/transactions?account=${encodeURIComponent(account.id)}`}
                    className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-50 dark:hover:bg-primary-50"
                  >
                    <i className="ri-history-line text-sm" aria-hidden="true" />
                    الحركات
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="ri-wallet-3-line"
          title="لا توجد حسابات"
          description="أضف أول حساب مالي (كاش أو إنستا باي) لتبدأ تسجيل مصروفاتك عليه."
          action={
            <Button icon="ri-add-line" onClick={() => setEditor("cash")}>
              إضافة حساب
            </Button>
          }
        />
      )}

      <Card className="mt-4">
        <CardHeader title="كيف تعمل الأرصدة؟" icon="ri-information-line" />
        <ul className="space-y-2 text-xs leading-6 text-foreground-600">
          <li className="flex gap-2">
            <i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />
            عند تسجيل مصروف يُخصم المبلغ تلقائيًا من الحساب المحدد.
          </li>
          <li className="flex gap-2">
            <i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />
            عند تسجيل دخل يُضاف المبلغ إلى الحساب المستلم.
          </li>
          <li className="flex gap-2">
            <i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />
            التحويل بين الحسابات ينقل المبلغ فقط ولا يُحسب مصروفًا أو دخلًا.
          </li>
          <li className="flex gap-2">
            <i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />
            الأرصدة تُرحّل تلقائيًا بين الشهور لأن كل حساب يحتفظ برصيده التراكمي.
          </li>
        </ul>
      </Card>

      {editor && (
        <AccountModal
          onClose={() => setEditor(null)}
          account={typeof editor === "string" ? undefined : editor}
          initialType={typeof editor === "string" ? editor : editor.type}
        />
      )}

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="حذف الحساب"
        description="سيتم حذف الحساب وكل المعاملات المرتبطة به، وستتغير إحصائياتك وأرصدتك."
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
                if (pendingDelete) deleteAccount(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              حذف الحساب
            </Button>
          </>
        }
      >
        <div className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm">
          <p className="font-medium text-foreground-950">{pendingDelete?.name}</p>
          <p className="mt-1 text-xs text-foreground-500">
            سيتم حذف {pendingCount} معاملة مرتبطة بهذا الحساب. لا يمكن التراجع.
          </p>
        </div>
      </Modal>
    </>
  );
}