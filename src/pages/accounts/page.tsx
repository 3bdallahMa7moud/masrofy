import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Account } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import AccountModal from "@/pages/accounts/components/AccountModal";
import { ACCOUNT_TYPES } from "@/data/defaults";
import { formatMoney } from "@/lib/format";
import { accountTransactions } from "@/lib/selectors";

export default function AccountsPage() {
  const { accounts, transactions, balances, deleteAccount } = useFinance();
  const { openQuickAdd } = useQuickAdd();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Account | null>(null);

  const total = useMemo(() => Object.values(balances).reduce((sum, value) => sum + value, 0), [balances]);
  const pendingCount = pendingDelete ? accountTransactions(transactions, pendingDelete.id).length : 0;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (account: Account) => {
    setEditing(account);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="الحسابات المالية"
        subtitle="تابع أرصدة الكاش والمحافظ والحسابات البنكية في مكان واحد."
        actions={
          <>
            <Button variant="outline" icon="ri-arrow-left-right-line" onClick={() => openQuickAdd("transfer")}>
              تحويل بين الحسابات
            </Button>
            <Button icon="ri-add-line" onClick={openCreate}>
              حساب جديد
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">إجمالي الأرصدة</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">{formatMoney(total)}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">عدد الحسابات</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">{accounts.length}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">عدد المعاملات</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">{transactions.length}</p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">أعلى رصيد</p>
          <p className="mt-2 font-heading text-lg font-semibold tabular-nums text-foreground-950">
            {formatMoney(Math.max(0, ...accounts.map((account) => balances[account.id] || 0)))}
          </p>
        </div>
      </div>

      {accounts.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {accounts.map((account) => {
            const balance = balances[account.id] || 0;
            const count = accountTransactions(transactions, account.id).length;
            return (
              <Card key={account.id} className="relative overflow-hidden">
                <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: account.color }} />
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
                      onClick={() => openEdit(account)}
                      aria-label={`تعديل ${account.name}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-primary-700"
                    >
                      <i className="ri-edit-line text-sm" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(account)}
                      aria-label={`حذف ${account.name}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense"
                    >
                      <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <p className={`mt-3 font-heading text-xl font-semibold tabular-nums ${balance < 0 ? "text-expense" : "text-foreground-950"}`}>
                  {formatMoney(balance)}
                </p>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-foreground-500">
                  <span>رصيد افتتاحي {formatMoney(account.openingBalance, { currency: false })}</span>
                  <span>{count} معاملة</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="ri-add-line"
                    onClick={() => openQuickAdd("expense", null, account.id)}
                  >
                    مصروف
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    icon="ri-arrow-down-line"
                    onClick={() => openQuickAdd("income", null, account.id)}
                  >
                    دخل
                  </Button>
                  <Link
                    to={`/transactions?account=${account.id}`}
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
            <Button icon="ri-add-line" onClick={openCreate}>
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

      <AccountModal open={formOpen} onClose={() => setFormOpen(false)} account={editing} />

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