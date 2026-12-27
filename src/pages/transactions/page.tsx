import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useFinance } from "@/context/FinanceContext";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Field";
import TransactionRow from "@/components/transaction/TransactionRow";
import { formatMoney, monthKeyOf } from "@/lib/format";
import { isExpenseLike } from "@/lib/selectors";
import { downloadFile, transactionsToCsv } from "@/lib/csv";

type SortKey = "newest" | "oldest" | "amount-desc" | "amount-asc";
type KindFilter = "all" | "expense" | "income" | "transfer" | "other";

const EDITABLE: string[] = ["expense", "income", "transfer"];

export default function TransactionsPage() {
  const { transactions, accounts, categories, deleteTransaction, data } = useFinance();
  const { openQuickAdd } = useQuickAdd();
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState("");
  const [accountId, setAccountId] = useState(searchParams.get("account") || "all");
  const [categoryId, setCategoryId] = useState("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    const list = transactions.filter((tx) => {
      if (query.trim()) {
        const target = `${tx.title} ${tx.note || ""}`.toLowerCase();
        if (!target.includes(query.trim().toLowerCase())) return false;
      }
      if (accountId !== "all" && tx.accountId !== accountId && tx.toAccountId !== accountId) return false;
      if (categoryId !== "all" && tx.categoryId !== categoryId) return false;
      if (kind === "other" && !["lend", "borrow", "debt_in", "debt_out", "save", "save_out"].includes(tx.kind)) return false;
      if (kind !== "all" && kind !== "other" && tx.kind !== kind) return false;
      if (from) {
        const txMonth = monthKeyOf(tx.date);
        if (txMonth < from) return false;
      }
      if (to) {
        const txMonth = monthKeyOf(tx.date);
        if (txMonth > to) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sort === "amount-desc") return b.amount - a.amount;
      if (sort === "amount-asc") return a.amount - b.amount;
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
      return sort === "oldest" ? -diff : diff;
    });
  }, [transactions, query, accountId, categoryId, kind, from, to, sort]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    filtered.forEach((tx) => {
      if (tx.kind === "income") income += tx.amount;
      if (isExpenseLike(tx)) expense += tx.amount;
    });
    return { income, expense };
  }, [filtered]);

  const resetFilters = () => {
    setQuery("");
    setAccountId("all");
    setCategoryId("all");
    setKind("all");
    setFrom("");
    setTo("");
    setSort("newest");
  };

  const handleExport = () => {
    if (!filtered.length) {
      setNotice("لا توجد معاملات لتصديرها بالفلترة الحالية.");
      return;
    }
    const csv = transactionsToCsv(filtered, accounts, categories);
    downloadFile(`masrofy-transactions-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8;");
    setNotice(`تم تصدير ${filtered.length} معاملة إلى ملف CSV.`);
  };

  const target = transactions.find((tx) => tx.id === pendingDelete);

  return (
    <>
      <PageHeader
        title="سجل المعاملات"
        subtitle="ابحث وفلتر وعدّل كل حركاتك المالية في مكان واحد."
        actions={
          <>
            <Button variant="outline" icon="ri-download-2-line" onClick={handleExport}>
              تصدير CSV
            </Button>
            <Button icon="ri-add-line" onClick={() => openQuickAdd("expense")}>
              معاملة جديدة
            </Button>
          </>
        }
      />

      <Card className="mb-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="بحث بالاسم أو الملاحظات">
            <div className="relative">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="مثال: قهوة، بنزين، راتب"
                className="ps-9"
              />
              <i className="ri-search-line absolute start-3 top-1/2 -translate-y-1/2 text-base text-foreground-400" aria-hidden="true" />
            </div>
          </Field>
          <Field label="الحساب">
            <Select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="all">كل الحسابات</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="التصنيف">
            <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="all">كل التصنيفات</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="نوع المعاملة">
            <Select value={kind} onChange={(event) => setKind(event.target.value as KindFilter)}>
              <option value="all">الكل</option>
              <option value="expense">مصروف</option>
              <option value="income">دخل</option>
              <option value="transfer">تحويل بين الحسابات</option>
              <option value="other">ديون وادخار</option>
            </Select>
          </Field>
          <Field label="من شهر">
            <Input type="month" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="إلى شهر">
            <Input type="month" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <Field label="الترتيب">
            <Select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
              <option value="newest">الأحدث أولًا</option>
              <option value="oldest">الأقدم أولًا</option>
              <option value="amount-desc">الأعلى مبلغًا</option>
              <option value="amount-asc">الأقل مبلغًا</option>
            </Select>
          </Field>
          <div className="flex items-end">
            <Button variant="ghost" icon="ri-refresh-line" onClick={resetFilters} block>
              إعادة ضبط الفلاتر
            </Button>
          </div>
        </div>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
          <p className="text-[11px] text-foreground-500">عدد النتائج</p>
          <p className="mt-0.5 font-heading text-sm font-semibold tabular-nums text-foreground-950">{filtered.length}</p>
        </div>
        <div className="rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
          <p className="text-[11px] text-foreground-500">إجمالي الدخل</p>
          <p className="mt-0.5 font-heading text-sm font-semibold tabular-nums text-income">{formatMoney(summary.income)}</p>
        </div>
        <div className="rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
          <p className="text-[11px] text-foreground-500">إجمالي المصروفات</p>
          <p className="mt-0.5 font-heading text-sm font-semibold tabular-nums text-expense">{formatMoney(summary.expense)}</p>
        </div>
        <div className="rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
          <p className="text-[11px] text-foreground-500">الصافي</p>
          <p className="mt-0.5 font-heading text-sm font-semibold tabular-nums text-foreground-950">
            {formatMoney(summary.income - summary.expense)}
          </p>
        </div>
      </div>

      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2 text-xs text-primary-800 dark:bg-primary-50 dark:text-primary-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="إغلاق التنبيه" className="cursor-pointer">
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <Card padded={false}>
        {filtered.length ? (
          <div className="divide-y divide-background-100 px-3 py-1 md:px-4">
            {filtered.map((tx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                categories={categories}
                accountName={accounts.find((account) => account.id === tx.accountId)?.name}
                onEdit={EDITABLE.includes(tx.kind) ? () => openQuickAdd("expense", tx) : undefined}
                onDelete={() => setPendingDelete(tx.id)}
              />
            ))}
          </div>
        ) : (
          <div className="p-4">
            <EmptyState
              icon="ri-receipt-line"
              title={transactions.length ? "لا توجد معاملات مطابقة" : "سجل المعاملات فارغ"}
              description={
                transactions.length
                  ? "جرّب تغيير كلمات البحث أو الفلاتر لعرض نتائج أخرى."
                  : "ابدأ بتسجيل أول مصروف أو دخل، وسيظهر هنا مباشرة."
              }
              action={
                transactions.length ? (
                  <Button variant="outline" icon="ri-refresh-line" onClick={resetFilters}>
                    إعادة ضبط الفلاتر
                  </Button>
                ) : (
                  <Button icon="ri-add-line" onClick={() => openQuickAdd("expense")}>
                    إضافة معاملة
                  </Button>
                )
              }
            />
          </div>
        )}
      </Card>

      <p className="mt-4 text-[10px] text-foreground-400">
        ملاحظة: معاملات الديون والادخار تُعدّل من صفحاتها المخصصة حتى يبقى الرصيد متوافقًا مع السجل.
        {data.debts.length ? ` لديك ${data.debts.length} سجل ديون.` : ""}
      </p>

      <Modal
        open={Boolean(target)}
        onClose={() => setPendingDelete(null)}
        title="حذف المعاملة"
        description="سيتم حذف المعاملة وتحديث الأرصدة والإحصائيات فورًا. لا يمكن التراجع بعد الحذف."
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
                if (target) deleteTransaction(target.id);
                setPendingDelete(null);
                setNotice("تم حذف المعاملة وتحديث الأرصدة.");
              }}
            >
              حذف نهائي
            </Button>
          </>
        }
      >
        {target ? (
          <div className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm">
            <p className="font-medium text-foreground-950">{target.title}</p>
            <p className="mt-1 text-xs text-foreground-500">
              المبلغ: {formatMoney(target.amount)} · {accounts.find((account) => account.id === target.accountId)?.name}
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}