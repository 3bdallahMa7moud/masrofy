import { useMemo, useRef, useState } from "react";
import type { Category } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { useAuth } from "@/components/auth/LoginGate";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import CategoryModal from "@/pages/settings/components/CategoryModal";
import { downloadFile } from "@/lib/csv";
import { formatDate, formatMoney } from "@/lib/format";

interface Message {
  type: "success" | "error";
  text: string;
}

export default function SettingsPage() {
  const {
    data,
    categories,
    accounts,
    transactions,
    debts,
    goals,
    netWorth,
    setTheme,
    exportBackup,
    importBackup,
    resetAll,
    deleteCategory,
    syncState,
    lastSyncedAt,
    syncError,
    syncNow,
  } = useFinance();
  const { isCloudAuth, userEmail } = useAuth();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [categoryModal, setCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const usage = useMemo(() => {
    const map: Record<string, number> = {};
    transactions.forEach((tx) => {
      if (tx.categoryId) map[tx.categoryId] = (map[tx.categoryId] || 0) + 1;
    });
    return map;
  }, [transactions]);

  const totals = useMemo(
    () => ({
      transactions: transactions.length,
      accounts: accounts.length,
      debts: debts.length,
      goals: goals.length,
      categories: categories.length,
    }),
    [transactions.length, accounts.length, debts.length, goals.length, categories.length],
  );

  const handleExport = () => {
    const payload = exportBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`masrofy-backup-${stamp}.json`, payload, "application/json;charset=utf-8;");
    setMessage({ type: "success", text: "تم تنزيل النسخة الاحتياطية وحفظ تاريخها." });
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      importBackup(text);
      setMessage({ type: "success", text: `تم استيراد النسخة الاحتياطية بنجاح (${file.name}).` });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "تعذر قراءة الملف.";
      setMessage({ type: "error", text: `فشل الاستيراد: ${detail}` });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <>
      <PageHeader title="الإعدادات" subtitle="خصص التصنيفات، وأدر نسخك الاحتياطية وبياناتك." />

      {message ? (
        <div
          className={`mb-4 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs ${
            message.type === "success" ? "bg-primary-50 text-primary-800 dark:bg-primary-50 dark:text-primary-800" : "bg-expense-soft text-expense"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <i className={message.type === "success" ? "ri-check-line" : "ri-error-warning-line"} aria-hidden="true" />
            {message.text}
          </span>
          <button type="button" onClick={() => setMessage(null)} aria-label="إغلاق" className="cursor-pointer">
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="المظهر" subtitle="اختر الوضع المريح لعينيك" icon="ri-palette-line" />
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: "light", label: "نهاري", icon: "ri-sun-line" },
                { value: "dark", label: "ليلي", icon: "ri-moon-line" },
              ] as const
            ).map((option) => {
              const active = data.settings.theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTheme(option.value)}
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-3 py-4 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary-400 bg-primary-50 text-primary-800"
                      : "border-background-200 bg-background-50 text-foreground-600 hover:border-background-300"
                  }`}
                >
                  <i className={`${option.icon} text-lg`} aria-hidden="true" />
                  {option.label}
                  {active ? <span className="text-[10px] font-normal">مُفعّل</span> : null}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-foreground-500">
            يتم حفظ تفضيلك تلقائيًا ويُطبق في كل الصفحات.
          </p>
        </Card>

        <Card>
          <CardHeader
            title="النسخ الاحتياطي"
            subtitle="صدّر بياناتك كملف JSON أو استعد نسخة سابقة"
            icon="ri-database-2-line"
            action={
              <span className="rounded-full bg-background-100 px-2.5 py-1 text-[10px] text-foreground-500">
                آخر نسخة: {data.settings.lastBackupAt ? formatDate(data.settings.lastBackupAt, true) : "لا يوجد"}
              </span>
            }
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button icon="ri-download-cloud-2-line" onClick={handleExport} block>
              تنزيل نسخة JSON
            </Button>
            <Button variant="outline" icon="ri-upload-cloud-2-line" onClick={() => fileRef.current?.click()} block>
              استيراد نسخة
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => handleImport(event.target.files?.[0])}
          />
          <p className="mt-3 rounded-xl bg-background-100 px-3 py-2.5 text-[11px] leading-5 text-foreground-500">
            <i className="ri-shield-check-line me-1 align-middle" aria-hidden="true" />
            الاستيراد يستبدل البيانات الحالية بعد التحقق من صحة الملف. احتفظ بنسخة قبل الاستيراد.
          </p>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="التصنيفات"
          subtitle="أضف أو عدّل تصنيفات المصروفات وألوانها وأيقوناتها"
          icon="ri-price-tag-3-line"
          action={
            <Button
              size="sm"
              icon="ri-add-line"
              onClick={() => {
                setEditingCategory(null);
                setCategoryModal(true);
              }}
            >
              تصنيف جديد
            </Button>
          }
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {categories.map((category) => (
            <div key={category.id} className="flex items-center gap-2.5 rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${category.color}1f`, color: category.color }}>
                <i className={`${category.icon} text-sm`} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground-950">{category.name}</p>
                <p className="text-[10px] text-foreground-500">{usage[category.id] || 0} معاملة</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCategory(category);
                  setCategoryModal(true);
                }}
                aria-label={`تعديل ${category.name}`}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-primary-700"
              >
                <i className="ri-edit-line text-sm" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPendingDelete(category)}
                aria-label={`حذف ${category.name}`}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense"
              >
                <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="بياناتك" subtitle="ملخص ما هو محفوظ على جهازك" icon="ri-file-list-3-line" />
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-background-100 px-3 py-2">
              <p className="text-foreground-500">المعاملات</p>
              <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.transactions}</p>
            </div>
            <div className="rounded-lg bg-background-100 px-3 py-2">
              <p className="text-foreground-500">الحسابات</p>
              <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.accounts}</p>
            </div>
            <div className="rounded-lg bg-background-100 px-3 py-2">
              <p className="text-foreground-500">التصنيفات</p>
              <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.categories}</p>
            </div>
            <div className="rounded-lg bg-background-100 px-3 py-2">
              <p className="text-foreground-500">الديون</p>
              <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.debts}</p>
            </div>
          </div>
          <ul className="mt-3 space-y-1.5 text-[11px] leading-5 text-foreground-500">
            <li className="flex items-start gap-1.5">
              <i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />
              العملة الأساسية: الجنيه المصري (EGP)
            </li>
            <li className="flex items-start gap-1.5">
              <i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />
              {isCloudAuth
                ? `مزامنة سحابية مفعّلة عبر Supabase (${userEmail || "حسابك"})`
                : "التخزين محلي في متصفحك حاليًا (أضف مفاتيح Supabase لتفعيل المزامنة)"}
            </li>
            {isCloudAuth ? (
              <li className="flex items-center justify-between gap-2 rounded-lg bg-background-100 px-2.5 py-2">
                <span className="text-[11px] text-foreground-600">
                  {syncState === "synced" && lastSyncedAt
                    ? `آخر مزامنة: ${formatDate(lastSyncedAt, true)}`
                    : syncState === "syncing"
                      ? "جاري المزامنة…"
                      : syncError || "جاهز للمزامنة"}
                </span>
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  className="cursor-pointer rounded-md bg-primary-600 px-2.5 py-1 text-[10px] font-semibold text-background-50 hover:bg-primary-700"
                >
                  مزامنة الآن
                </button>
              </li>
            ) : null}
          </ul>
        </Card>

        <Card className="border-expense-soft">
          <CardHeader title="منطقة الخطر" subtitle="حذف جميع البيانات نهائيًا" icon="ri-alert-line" />
          <p className="rounded-xl bg-expense-soft px-3 py-2.5 text-[11px] leading-5 text-expense">
            سيتم حذف كل المعاملات والحسابات والديون والأهداف والميزانيات والتصنيفات المخصصة من هذا الجهاز. لا يمكن التراجع
            إلا باستخدام نسخة احتياطية.
          </p>
          <Button variant="danger" icon="ri-delete-bin-7-line" block className="mt-3" onClick={() => setClearOpen(true)}>
            حذف جميع البيانات
          </Button>
        </Card>
      </div>

      <p className="mt-5 text-center text-[10px] text-foreground-400">
        مصروفاتي · إصدار 1.0 · إجمالي أموالك الحالي {formatMoney(netWorth)}
      </p>

      <CategoryModal open={categoryModal} onClose={() => setCategoryModal(false)} category={editingCategory} />

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="حذف التصنيف"
        description="لن تُحذف المعاملات، لكنها ستُنقل إلى تصنيف آخر متاح."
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
                if (pendingDelete) deleteCategory(pendingDelete.id);
                setPendingDelete(null);
                setMessage({ type: "success", text: "تم حذف التصنيف ونقل معاملاته." });
              }}
            >
              حذف
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm text-foreground-700">
          {pendingDelete?.name} · {usage[pendingDelete?.id || ""] || 0} معاملة
        </p>
      </Modal>

      <Modal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="تأكيد حذف جميع البيانات"
        description="هذه العملية نهائية ولا يمكن التراجع عنها."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setClearOpen(false)}>
              إلغاء
            </Button>
            <Button
              variant="danger"
              icon="ri-delete-bin-7-line"
              onClick={() => {
                resetAll();
                setClearOpen(false);
                setMessage({ type: "success", text: "تم حذف جميع البيانات وإعادة التطبيق لحالته الأولى." });
              }}
            >
              حذف كل شيء
            </Button>
          </>
        }
      >
        <ul className="space-y-2 rounded-xl border border-expense-soft bg-expense-soft/60 p-3 text-xs text-expense">
          <li className="flex items-center gap-1.5">
            <i className="ri-close-circle-line" aria-hidden="true" />
            سيتم حذف {totals.transactions} معاملة و{totals.accounts} حساب
          </li>
          <li className="flex items-center gap-1.5">
            <i className="ri-close-circle-line" aria-hidden="true" />
            سيتم حذف {totals.debts} دين و{totals.goals} هدف ادخار
          </li>
          <li className="flex items-center gap-1.5">
            <i className="ri-close-circle-line" aria-hidden="true" />
            ستُحذف كل الميزانيات وملخصات الشهور
          </li>
        </ul>
      </Modal>
    </>
  );
}