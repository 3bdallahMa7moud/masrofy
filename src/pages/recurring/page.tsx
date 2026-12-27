import { useMemo, useState, type FormEvent } from "react";
import type { RecurringCadence, RecurringItem } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Field";
import { formatDate, formatMoney } from "@/lib/format";
import { recurringMonthlyTotals } from "@/lib/selectors";

const CADENCE_LABELS: Record<RecurringCadence, string> = {
  monthly: "شهري",
  weekly: "أسبوعي",
  yearly: "سنوي",
};

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysUntil(ymd: string): number {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1).getTime();
  return Math.round((target - startToday) / 86400000);
}

export default function RecurringPage() {
  const { recurring, accounts, categories, addRecurring, toggleRecurring, logRecurringNow, deleteRecurring } =
    useFinance();

  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RecurringItem | null>(null);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"all" | "expense" | "income">("all");

  // Form
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<RecurringCadence>("monthly");
  const [nextDueDate, setNextDueDate] = useState(todayYmd());
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [categoryId, setCategoryId] = useState(categories[6]?.id || categories[0]?.id || "");
  const [note, setNote] = useState("");

  const summary = useMemo(() => recurringMonthlyTotals(recurring), [recurring]);

  const list = useMemo(() => {
    return recurring
      .filter((item) => (filter === "all" ? true : item.kind === filter))
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.nextDueDate.localeCompare(b.nextDueDate);
      });
  }, [recurring, filter]);

  const openModal = () => {
    setTitle("");
    setKind("expense");
    setAmount("");
    setCadence("monthly");
    setNextDueDate(todayYmd());
    setAccountId(accounts[0]?.id || "");
    setCategoryId(categories.find((c) => c.id === "subscriptions")?.id || categories[0]?.id || "");
    setNote("");
    setModalOpen(true);
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(amount);
    if (!title.trim() || !value || !accountId) return;
    addRecurring({
      title,
      kind,
      amount: value,
      cadence,
      nextDueDate,
      accountId,
      categoryId: kind === "expense" ? categoryId : undefined,
      note,
    });
    setModalOpen(false);
    setNotice("تمت إضافة الالتزام المتكرر بنجاح.");
  };

  const handleLog = (item: RecurringItem) => {
    if (logRecurringNow(item.id)) {
      setNotice(`تم تسجيل «${item.title}» (${formatMoney(item.amount)}) وتحديث الموعد القادم.`);
    }
  };

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name || "—";
  const categoryOf = (id?: string) => categories.find((c) => c.id === id);

  return (
    <>
      <PageHeader
        title="الاشتراكات والمعاملات المتكررة"
        subtitle="تابع التزاماتك الشهرية والراتب والاشتراكات وسجّلها بضغطة واحدة."
        actions={
          <Button icon="ri-add-line" onClick={openModal}>
            إضافة متكرر
          </Button>
        }
      />

      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2 text-xs text-primary-800 dark:bg-primary-50 dark:text-primary-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="إغلاق" className="cursor-pointer">
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">التزامات شهرية ثابتة</p>
          <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-expense">
            {formatMoney(summary.expense)}
          </p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">دخل شهري متكرر</p>
          <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-income">
            {formatMoney(summary.income)}
          </p>
        </div>
        <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
          <p className="text-xs text-foreground-500">مستحق التسجيل الآن</p>
          <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-foreground-950">
            {summary.dueCount}
          </p>
        </div>
      </div>

      <div className="mb-4 flex w-full gap-1 rounded-xl bg-background-200/60 p-1 sm:w-fit">
        {(
          [
            { key: "all", label: `الكل (${recurring.length})` },
            { key: "expense", label: `مصروفات واشتراكات (${recurring.filter((i) => i.kind === "expense").length})` },
            { key: "income", label: `دخل متكرر (${recurring.filter((i) => i.kind === "income").length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`flex-1 cursor-pointer rounded-lg px-3.5 py-2 text-xs font-medium transition-colors sm:flex-none ${
              filter === tab.key ? "bg-background-50 text-foreground-950 shadow-sm" : "text-foreground-600"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {list.length ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {list.map((item) => {
            const diff = daysUntil(item.nextDueDate);
            const isDue = item.active && diff <= 0;
            const isSoon = item.active && diff > 0 && diff <= 5;
            const cat = categoryOf(item.categoryId);
            return (
              <Card key={item.id} className={!item.active ? "opacity-65" : ""}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: cat ? `${cat.color}1f` : item.kind === "income" ? "#2f8f6b1f" : "#c9544f1f",
                        color: cat ? cat.color : item.kind === "income" ? "#2f8f6b" : "#c9544f",
                      }}
                    >
                      <i
                        className={`${cat?.icon || (item.kind === "income" ? "ri-arrow-down-line" : "ri-repeat-2-line")} text-lg`}
                        aria-hidden="true"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-heading text-sm font-semibold text-foreground-950">{item.title}</p>
                      <p className="text-[11px] text-foreground-500">
                        {CADENCE_LABELS[item.cadence]} · {accountName(item.accountId)}
                        {cat ? ` · ${cat.name}` : ""}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-heading text-sm font-semibold tabular-nums ${
                      item.kind === "income" ? "text-income" : "text-expense"
                    }`}
                  >
                    {item.kind === "income" ? "+" : "−"}
                    {formatMoney(item.amount)}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background-100 px-3 py-2 text-[11px]">
                  <span className="text-foreground-600">
                    <i className="ri-calendar-event-line me-1 align-middle" aria-hidden="true" />
                    الموعد القادم: <strong>{formatDate(item.nextDueDate)}</strong>
                  </span>
                  {!item.active ? (
                    <span className="rounded-full bg-background-200 px-2 py-0.5 text-[10px] text-foreground-600">
                      متوقف مؤقتًا
                    </span>
                  ) : isDue ? (
                    <span className="rounded-full bg-expense-soft px-2 py-0.5 text-[10px] font-semibold text-expense">
                      {diff === 0 ? "مستحق اليوم" : `متأخر ${Math.abs(diff)} يوم`}
                    </span>
                  ) : isSoon ? (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning">
                      بعد {diff} أيام
                    </span>
                  ) : (
                    <span className="text-foreground-400">بعد {diff} يوم</span>
                  )}
                </div>

                {item.note ? (
                  <p className="mt-2 text-[11px] text-foreground-500">{item.note}</p>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={isDue ? "primary" : "secondary"}
                    icon="ri-checkbox-circle-line"
                    disabled={!item.active}
                    onClick={() => handleLog(item)}
                  >
                    تسجيل الآن
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={item.active ? "ri-pause-circle-line" : "ri-play-circle-line"}
                    onClick={() => toggleRecurring(item.id)}
                  >
                    {item.active ? "إيقاف" : "تفعيل"}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(item)}
                    aria-label={`حذف ${item.title}`}
                    className="ms-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-foreground-400 hover:bg-expense-soft hover:text-expense"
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
          icon="ri-repeat-2-line"
          title="لا توجد معاملات متكررة بعد"
          description="أضف اشتراكاتك (إنترنت، جيم، سبوتيفاي) أو دخلك الشهري لتتابع مواعيدها وتسجّلها بضغطة واحدة."
          action={
            <Button icon="ri-add-line" onClick={openModal}>
              إضافة أول التزام
            </Button>
          }
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="إضافة معاملة متكررة"
        description="ستظهر هنا مع تذكير بموعدها ويمكنك تسجيلها في حساباتك بضغطة واحدة."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" form="recurring-form" icon="ri-check-line">
              حفظ
            </Button>
          </>
        }
      >
        <form id="recurring-form" onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-background-100 p-1">
            {(
              [
                { value: "expense", label: "مصروف / اشتراك" },
                { value: "income", label: "دخل متكرر" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setKind(option.value)}
                className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition-colors ${
                  kind === option.value
                    ? "bg-background-50 text-foreground-950 shadow-sm"
                    : "text-foreground-500"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="الاسم">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: اشتراك الإنترنت، الراتب"
                required
              />
            </Field>
            <Field label="المبلغ (ج.م)">
              <Input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="التكرار">
              <Select value={cadence} onChange={(e) => setCadence(e.target.value as RecurringCadence)}>
                <option value="monthly">شهري</option>
                <option value="weekly">أسبوعي</option>
                <option value="yearly">سنوي</option>
              </Select>
            </Field>
            <Field label="الموعد القادم">
              <Input type="date" value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} required />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="الحساب">
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </Select>
            </Field>
            {kind === "expense" ? (
              <Field label="التصنيف">
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </div>

          <Field label="ملاحظة (اختياري)">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="أي تفاصيل إضافية" />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="حذف المعاملة المتكررة"
        description="لن تُحذف المعاملات المسجلة سابقًا، سيتم فقط إزالة هذا التذكير المتكرر."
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
                if (pendingDelete) deleteRecurring(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              حذف
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm text-foreground-700">
          {pendingDelete?.title} · {formatMoney(pendingDelete?.amount || 0)}
        </p>
      </Modal>
    </>
  );
}
