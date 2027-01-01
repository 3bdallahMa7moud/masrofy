import { categoryAmount, repeatInput } from "@/lib/transactionTools";
import { localDay, removalError } from "@/lib/ledger";
import { useMemo, useState } from "react";
import { useSearchParams, useLocation } from "react-router-dom";
import { useFinance } from "@/context/FinanceContext";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Field";
import TransactionRow from "@/components/transaction/TransactionRow";
import { validMonth, formatMoney, monthKeyOf, relativeDay } from "@/lib/format";
import { detectDuplicateIds } from "@/lib/insights";
import { isExpenseLike } from "@/lib/selectors";
import { downloadFile, transactionsToCsv } from "@/lib/csv";

type SortKey = "newest" | "oldest" | "amount-desc" | "amount-asc";
type KindFilter = "all" | "expense" | "income" | "transfer" | "other";

const EDITABLE: string[] = ["expense", "income", "transfer"];

export default function TransactionsPage() {
  const { transactions, accounts, categories, addTransaction, deleteTransaction, bulkUpdateCategory, bulkDeleteTransactions, data } = useFinance();
  const { openQuickAdd } = useQuickAdd();
  const [searchParams] = useSearchParams();

  const [focusId, setFocusId] = useState(searchParams.get("tx"));
  const location = useLocation();
  const [query, setQuery] = useState<string>(typeof location.state?.query === "string" ? location.state.query : "");
  const [accountId, setAccountId] = useState(searchParams.get("account") || "all");
  const [categoryId, setCategoryId] = useState("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const selectedMonth = searchParams.get("month") || "";
  const initialMonth = validMonth(selectedMonth) ? selectedMonth : "";
  const [from, setFrom] = useState(initialMonth);
  const [to, setTo] = useState(initialMonth);
  const [sort, setSort] = useState<SortKey>("newest");
  const [restoredDate, setRestoredDate] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCatOpen, setBulkCatOpen] = useState(false);
  const [bulkCategory, setBulkCategory] = useState(categories[0]?.id || "");
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  const duplicateIds = useMemo(() => detectDuplicateIds(transactions), [transactions]);
  const filters = [accountId !== "all", categoryId !== "all", kind !== "all", from || to, sort !== "newest", onlyDuplicates].filter(Boolean).length;
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    const list = transactions.filter((tx) => {
      if (focusId && tx.id !== focusId) return false;
      if (onlyDuplicates && !duplicateIds.has(tx.id)) return false;
      if (query.trim()) {
        const target = `${tx.title} ${tx.note || ""}`.toLowerCase();
        if (!target.includes(query.trim().toLowerCase())) return false;
      }
      if (accountId !== "all" && tx.accountId !== accountId && tx.toAccountId !== accountId) return false;
      if (categoryId !== "all" && !categoryAmount(tx, categoryId)) return false;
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

    const amount = (tx: typeof list[number]) => categoryId === "all" ? tx.amount : categoryAmount(tx, categoryId);
    return list.sort((a, b) => {
      if (sort === "amount-desc") return amount(b) - amount(a);
      if (sort === "amount-asc") return amount(a) - amount(b);
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
      return sort === "oldest" ? -diff : diff;
    });
  }, [transactions, focusId, onlyDuplicates, duplicateIds, query, accountId, categoryId, kind, from, to, sort]);

  const groupedByDay = useMemo(() => {
    if (sort === "amount-desc" || sort === "amount-asc") {
      return [{ dayKey: "all", label: sort === "amount-desc" ? "مرتبة من الأعلى مبلغًا" : "مرتبة من الأقل مبلغًا", net: 0, showNet: false, items: filtered }];
    }
    const map = new Map<string, { dayKey: string; label: string; net: number; showNet: boolean; items: typeof filtered }>();
    for (const tx of filtered) {
      const dayKey = localDay(new Date(tx.date));
      let group = map.get(dayKey);
      if (!group) {
        group = { dayKey, label: relativeDay(tx.date), net: 0, showNet: true, items: [] };
        map.set(dayKey, group);
      }
      group.items.push(tx);
      if (tx.kind === "income") group.net += tx.amount;
      else if (isExpenseLike(tx)) group.net -= categoryId === "all" ? tx.amount : categoryAmount(tx, categoryId);
    }
    return Array.from(map.values());
  }, [filtered, sort, categoryId]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    filtered.forEach((tx) => {
      if (tx.kind === "income") income += tx.amount;
      if (isExpenseLike(tx)) expense += categoryId === "all" ? tx.amount : categoryAmount(tx, categoryId);
    });
    return { income, expense };
  }, [filtered, categoryId]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetFilters = () => {
    setExpanded(false);
    setFocusId(null);
    setOnlyDuplicates(false);
    setSelectedIds(new Set());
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
    const csv = transactionsToCsv(filtered, accounts, categories, categoryId === "all" ? undefined : categoryId);
    downloadFile(`masrofy-transactions-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8;");
    setNotice(`تم تصدير ${filtered.length} معاملة إلى ملف CSV.`);
  };

  const target = transactions.find((tx) => tx.id === pendingDelete);
  const legacyPayment = target && !target.previousDueDate && [...data.recurring, ...data.installments].some(item => item.id === target.refId);
  const deleteError = target ? removalError(data, target, restoredDate) : "";

  const activeSelected = Array.from(selectedIds).filter((id) => filtered.some((tx) => tx.id === id));

  return (
    <>
      <PageHeader
        title="سجل المعاملات"
        subtitle="ابحث وفلتر وعدّل كل حركاتك المالية بتجميع يومي واضح وعمليات جماعية سريعة."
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

      {/* Quick Filter Chips */}
      {!focusId && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: "الكل" },
              { key: "expense", label: "مصروفات" },
              { key: "income", label: "دخل" },
              { key: "transfer", label: "تحويل" },
              { key: "other", label: "ديون وادخار" },
            ] as const
          ).map((chip) => {
            const active = kind === chip.key && !onlyDuplicates;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => { setKind(chip.key); setOnlyDuplicates(false); }}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-background-200 bg-background-50 text-foreground-600 hover:border-primary-300"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {duplicateIds.size > 0 && (
            <button
              type="button"
              aria-pressed={onlyDuplicates}
              onClick={() => setOnlyDuplicates((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                onlyDuplicates
                  ? "border-warning bg-warning text-white"
                  : "border-warning/40 bg-warning-soft text-warning"
              }`}
            >
              <i className="ri-file-copy-2-line" aria-hidden="true" />
              مكررات · {duplicateIds.size}
            </button>
          )}
        </div>
      )}

      {focusId ? <Button className="mb-4" variant="outline" icon="ri-list-check" onClick={resetFilters}>عرض كل المعاملات</Button> : <Card className="mb-4">
        <div className={"transaction-filters " + (expanded ? "expanded" : "")}>
          <Field label="بحث بالاسم أو الملاحظات">
            <div className="relative">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ابحث في المعاملات"
                className="ps-9"
              />
              <i className="ri-search-line absolute start-3 top-1/2 -translate-y-1/2 text-base text-foreground-400" aria-hidden="true" />
            </div>
          </Field>
          <button className="filter-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <i className="ri-filter-3-line" aria-hidden="true"/> الفلاتر {filters ? "(" + filters + ")" : ""}
          </button>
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
        {filters > 0 && !expanded && <button className="mt-3 text-xs text-primary-700 sm:hidden" onClick={resetFilters}>مسح الفلاتر المطبقة <i aria-hidden="true" className="ri-close-line"/></button>}
      </Card>}

      <section className="section-stats mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="عدد النتائج" value={String(filtered.length)} tone="neutral" icon="ri-list-check"/>
        <StatCard label="إجمالي الدخل" value={formatMoney(summary.income)} tone="income" icon="ri-arrow-left-down-line"/>
        <StatCard label="إجمالي المصروفات" value={formatMoney(summary.expense)} tone="expense" icon="ri-arrow-right-up-line"/>
        <StatCard label="الصافي" value={formatMoney(summary.income - summary.expense)} tone="primary" icon="ri-wallet-3-line"/>
      </section>

      {categoryId !== "all" && filtered.some(tx => tx.splits) && (
        <p className="mb-3 text-xs leading-5 text-foreground-500">المبالغ والتصدير تخص التصنيف المختار. عند التكرار أو التعديل أو الحذف، يتم تطبيق الإجراء على المعاملة بالكامل.</p>
      )}
      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2 text-xs text-primary-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="إغلاق التنبيه" className="cursor-pointer">
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {filtered.length ? (
        <div className="space-y-3">
          {groupedByDay.map((group) => (
            <Card key={group.dayKey} padded={false}>
              <div className="flex items-center justify-between gap-2 border-b border-background-200 bg-background-100/60 px-4 py-2.5 rounded-t-2xl">
                <strong className="font-heading text-xs font-bold text-foreground-800">{group.label}</strong>
                {group.showNet && group.net !== 0 && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      group.net > 0 ? "bg-income-soft text-income" : "bg-expense-soft text-expense"
                    }`}
                  >
                    <bdi dir="ltr">{group.net > 0 ? "+" : "−"}{formatMoney(Math.abs(group.net), { currency: false })}</bdi> ج.م
                  </span>
                )}
              </div>
              <div className="divide-y divide-background-100 px-3 py-1 md:px-4">
                {group.items.map((tx) => {
                  const canSelect = !tx.refId && EDITABLE.includes(tx.kind);
                  return (
                    <div key={tx.id} className="flex items-center gap-2">
                      {canSelect ? (
                        <input
                          type="checkbox"
                          checked={selectedIds.has(tx.id)}
                          onChange={() => toggleSelect(tx.id)}
                          aria-label={`تحديد ${tx.title}`}
                          className="h-4 w-4 shrink-0 cursor-pointer rounded accent-primary-600"
                        />
                      ) : (
                        <span className="w-4 shrink-0" aria-hidden="true" />
                      )}
                      <div className="min-w-0 flex-1">
                        <TransactionRow
                          transaction={tx}
                          categories={categories}
                          accountName={accounts.find((account) => account.id === tx.accountId)?.name}
                          selectedCategory={categoryId === "all" ? undefined : categoryId}
                          showDate={!group.showNet}
                          onRepeat={canSelect ? () => {
                            const input = repeatInput(tx);
                            if (!input || !addTransaction(input)) setNotice("تعذر تكرار المعاملة. راجع الحساب والتصنيفات.");
                            else setNotice("");
                          } : undefined}
                          onEdit={canSelect ? () => openQuickAdd("expense", tx) : undefined}
                          onDelete={() => { setRestoredDate(""); setPendingDelete(tx.id); }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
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
        </Card>
      )}

      {/* Floating Bulk Action Bar */}
      {activeSelected.length > 0 && (
        <div className="bulk-bar animate-scale-in" role="region" aria-label="عمليات جماعية">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold">
            <i className="ri-checkbox-circle-fill text-[#8ce7c6]" aria-hidden="true" />
            {activeSelected.length} محدد
          </span>
          <button
            type="button"
            onClick={() => { setBulkCategory(categories[0]?.id || ""); setBulkCatOpen(true); }}
            className="cursor-pointer rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
          >
            تغيير التصنيف
          </button>
          <button
            type="button"
            onClick={() => setBulkDeleteConfirm(true)}
            className="cursor-pointer rounded-xl bg-[#d95b43] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110"
          >
            حذف المحدد
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set())}
            aria-label="إلغاء التحديد"
            className="cursor-pointer rounded-lg p-1 text-white/80 hover:text-white"
          >
            <i className="ri-close-line text-base" aria-hidden="true" />
          </button>
        </div>
      )}

      <p className="mt-4 text-[10px] text-foreground-400">
        ملاحظة: معاملات الديون والادخار تُعدّل من صفحاتها المخصصة حتى يبقى الرصيد متوافقًا مع السجل.
        {data.debts.length ? ` لديك ${data.debts.length} سجل ديون.` : ""}
      </p>

      {/* Bulk Category Modal */}
      <Modal
        open={bulkCatOpen}
        onClose={() => setBulkCatOpen(false)}
        title={`تغيير تصنيف ${activeSelected.length} معاملة`}
        description="يُطبّق التصنيف الجديد على معاملات المصروفات المحددة فقط."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setBulkCatOpen(false)}>إلغاء</Button>
            <Button
              icon="ri-check-line"
              onClick={() => {
                const updated = bulkUpdateCategory(activeSelected, bulkCategory);
                setBulkCatOpen(false);
                setSelectedIds(new Set());
                setNotice(updated ? `تم تحديث تصنيف ${updated} مصروف.` : "لا توجد مصروفات قابلة للتعديل ضمن التحديد.");
              }}
            >
              تطبيق التصنيف
            </Button>
          </>
        }
      >
        <Field label="التصنيف الجديد">
          <Select value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      </Modal>

      {/* Bulk Delete Modal */}
      <Modal
        open={bulkDeleteConfirm}
        onClose={() => setBulkDeleteConfirm(false)}
        title={`حذف ${activeSelected.length} معاملة`}
        description="سيتم حذف المعاملات المحددة وتحديث الأرصدة مع حفظ نقطة استرداد محلية قبل الحذف."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setBulkDeleteConfirm(false)}>إلغاء</Button>
            <Button
              variant="danger"
              icon="ri-delete-bin-line"
              onClick={() => {
                const removed = bulkDeleteTransactions(activeSelected);
                setBulkDeleteConfirm(false);
                setSelectedIds(new Set());
                setNotice(`تم حذف ${removed} معاملة وتحديث الأرصدة.`);
              }}
            >
              حذف نهائي
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-xs text-foreground-700">
          هل أنت متأكد من حذف {activeSelected.length} معاملات محددة؟
        </p>
      </Modal>

      {/* Single Delete Modal */}
      <Modal
        open={Boolean(target)}
        onClose={() => setPendingDelete(null)}
        title="حذف المعاملة"
        description={target?.previousDueDate || legacyPayment ? "سيُلغى تسجيل الدفعة وسيعود موعد الاستحقاق السابق." : "سيتم حذف المعاملة وتحديث الأرصدة والإحصائيات فورًا."}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>إلغاء</Button>
            <Button
              variant="danger"
              disabled={!!deleteError}
              icon="ri-delete-bin-line"
              onClick={() => {
                if (!target || deleteError) return;
                deleteTransaction(target.id, legacyPayment ? restoredDate : undefined);
                setPendingDelete(null);
                setNotice("تم حذف المعاملة وتحديث الأرصدة.");
              }}
            >
              حذف نهائي
            </Button>
          </>
        }
      >
        {legacyPayment && <Field label="تاريخ الاستحقاق قبل تسجيل الدفعة القديمة"><Input type="date" value={restoredDate} onChange={e => setRestoredDate(e.target.value)} /></Field>}
        {deleteError && <p role="alert" className="my-2 text-sm text-expense">{deleteError}</p>}
        {target ? (
          <div className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm">
            <p className="font-medium text-foreground-950">{target.title}</p>
            <p className="mt-1 text-xs text-foreground-500">
              المبلغ <span className="tabular-nums">{formatMoney(target.amount)}</span> · {accounts.find((account) => account.id === target.accountId)?.name}
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
