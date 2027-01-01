import { readVault } from "@/lib/vault";
import { countReceiptBlobs, detachInlineReceipts, inlineReceiptStats } from "@/lib/receiptStore";
import { buildBackupPayload, parseBackup, STORAGE_KEY } from "@/lib/storage";
import { useEffect, useMemo, useRef, useState } from "react";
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

type SettingsTab = "appearance" | "categories" | "backup" | "sync";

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
    updatePreferences,
    replaceDataDirect,
    syncState,
    lastSyncedAt,
    syncError,
    syncNow,
  } = useFinance();
  const { isCloudAuth, userEmail, userId } = useAuth();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [categoryModal, setCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [blobCount, setBlobCount] = useState<number>(0);
  const [migratingBlobs, setMigratingBlobs] = useState(false);

  const inlineStats = useMemo(() => inlineReceiptStats(data), [data]);
  useEffect(() => {
    void countReceiptBlobs().then(setBlobCount).catch(() => setBlobCount(0));
  }, [data.transactions.length]);

  const usage = useMemo(() => {
    const map: Record<string, number> = {};
    transactions.forEach((tx) => {
      for (const part of tx.splits ?? []) map[part.categoryId] = (map[part.categoryId] || 0) + 1;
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
      const parsed = parseBackup(text);
      if (!window.confirm("استبدال بياناتك بنسخة تحتوي على " + parsed.transactions.length + " معاملة؟ ستُحفظ نسخة محلية قبل الاستبدال.")) return;
      importBackup(text);
      setMessage({ type: "success", text: `تم فتح النسخة الاحتياطية (${file.name}).` });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "تعذر قراءة الملف.";
      setMessage({ type: "error", text: `فشل الاستيراد: ${detail}` });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const TABS: { key: SettingsTab; label: string; icon: string }[] = [
    { key: "appearance", label: "المظهر والدورة", icon: "ri-palette-line" },
    { key: "categories", label: `التصنيفات (${categories.length})`, icon: "ri-price-tag-3-line" },
    { key: "backup", label: "النسخ والصور", icon: "ri-database-2-line" },
    { key: "sync", label: "المزامنة والأمان", icon: "ri-shield-check-line" },
  ];

  return (
    <>
      <PageHeader title="الإعدادات" subtitle="تحكّم في المظهر، دورة الراتب، التصنيفات، النسخ الاحتياطي، والمزامنة." />

      {message ? (
        <div
          className={`mb-4 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs ${
            message.type === "success" ? "bg-primary-50 text-primary-800" : "bg-expense-soft text-expense"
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

      {/* Clean 4-Tab Bar */}
      <div className="section-tabs mb-4 flex w-full flex-wrap gap-1 rounded-xl p-1 sm:w-fit" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            aria-pressed={tab === item.key}
            onClick={() => setTab(item.key)}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium sm:flex-none"
          >
            <i className={item.icon} aria-hidden="true" />
            {item.label}
          </button>
        ))}
      </div>

      {tab === "appearance" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="المظهر" subtitle="اختر الوضع المريح لعينيك" icon="ri-palette-line" />
            <div className="grid grid-cols-2 gap-3">
              {([
                { value: "light", label: "نهاري", icon: "ri-sun-line" },
                { value: "dark", label: "ليلي", icon: "ri-moon-line" },
              ] as const).map((option) => {
                const active = data.settings.theme === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTheme(option.value)}
                    className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border px-3 py-4 text-xs font-medium transition-colors ${
                      active
                        ? "border-primary-500 bg-primary-50 text-primary-800"
                        : "border-background-200 bg-background-50 text-foreground-600 hover:border-background-300"
                    }`}
                  >
                    <span aria-hidden="true" className={"theme-sample sample-" + option.value}><span /><span /><span /></span>
                    <i className={`${option.icon} text-lg`} aria-hidden="true" />
                    {option.label}
                    {active ? <span className="text-[10px] font-semibold">مُفعّل ✓</span> : null}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="الدورة المالية والذكاء المحلي"
              subtitle="بداية دورة الراتب، وحدة عرض الثروة، وحد الأمان للتوقعات"
              icon="ri-sliders-line"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-foreground-700">يوم بداية دورة الراتب (1–28)</span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={data.settings.cycleStartDay ?? 1}
                  onChange={(e) => updatePreferences({ cycleStartDay: Number(e.target.value) || 1 })}
                  className="form-control w-full rounded-xl border px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-foreground-700">عملة عرض الثروة</span>
                <select
                  value={data.settings.displayUnit ?? "EGP"}
                  onChange={(e) => updatePreferences({ displayUnit: e.target.value as "EGP" | "USD" | "GOLD21" })}
                  className="form-control w-full rounded-xl border px-3 py-2 text-sm"
                >
                  <option value="EGP">جنيه مصري (EGP)</option>
                  <option value="USD">دولار أمريكي (USD)</option>
                  <option value="GOLD21">جرام ذهب عيار 21</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-foreground-700">حد الأمان للسيولة (ج.م)</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={data.settings.safetyBuffer ?? 0}
                  onChange={(e) => updatePreferences({ safetyBuffer: Number(e.target.value) || 0 })}
                  className="form-control w-full rounded-xl border px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-foreground-700">نسبة الادخار المستهدفة (%)</span>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={data.settings.savingsTargetPct ?? 15}
                  onChange={(e) => updatePreferences({ savingsTargetPct: Number(e.target.value) || 0 })}
                  className="form-control w-full rounded-xl border px-3 py-2 text-sm tabular-nums"
                />
              </label>
            </div>
          </Card>
        </div>
      )}

      {tab === "categories" && (
        <Card>
          <CardHeader
            title="التصنيفات"
            subtitle="أضف أو عدّل تصنيفات المصروفات وألوانها وأيقوناتها"
            icon="ri-price-tag-3-line"
            action={
              <Button size="sm" icon="ri-add-line" onClick={() => { setEditingCategory(null); setCategoryModal(true); }}>
                تصنيف جديد
              </Button>
            }
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <div key={category.id} className="flex items-center gap-2.5 rounded-xl border border-background-200 bg-background-50 px-3 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${category.color}1f`, color: category.color }}>
                  <i className={`${category.icon} text-sm`} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground-950">{category.name}</p>
                  <p className="text-[10px] text-foreground-500">{usage[category.id] || 0} معاملة</p>
                </div>
                <button type="button" onClick={() => { setEditingCategory(category); setCategoryModal(true); }} aria-label={`تعديل ${category.name}`} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-primary-700">
                  <i className="ri-edit-line text-sm" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => setPendingDelete(category)} aria-label={`حذف ${category.name}`} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense">
                  <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "backup" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="النسخ الاحتياطي (JSON)"
              subtitle="صدّر بياناتك كملف JSON أو استعد نسخة سابقة"
              icon="ri-database-2-line"
              action={
                <span className="rounded-full bg-background-100 px-2.5 py-1 text-[10px] text-foreground-500">
                  آخر نسخة: {data.settings.lastBackupAt ? formatDate(data.settings.lastBackupAt, true) : "لا يوجد"}
                </span>
              }
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button icon="ri-download-cloud-2-line" onClick={handleExport} block>تنزيل نسخة JSON</Button>
              <Button variant="outline" icon="ri-upload-cloud-2-line" onClick={() => fileRef.current?.click()} block>استيراد نسخة</Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-primary-700">
              <button onClick={async () => {
                try {
                  const previous = await readVault(userId ?? "local", true);
                  if (!previous) return setMessage({ type: "error", text: "لا توجد نسخة سابقة بعد." });
                  downloadFile("masrofy-previous.json", buildBackupPayload(previous.data), "application/json");
                } catch { setMessage({ type: "error", text: "تعذر فتح النسخة السابقة." }); }
              }}>تنزيل النسخة السابقة</button>
              <button onClick={() => {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (raw === null) return setMessage({ type: "error", text: "لا توجد نسخة قديمة على هذا الجهاز." });
                downloadFile("masrofy-original.json", raw, "application/json");
              }}>تنزيل نسخة الجهاز قبل التحديث</button>
            </div>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(event) => handleImport(event.target.files?.[0])} />
            <p className="mt-3 rounded-xl bg-background-100 px-3 py-2.5 text-[11px] leading-5 text-foreground-500">
              <i className="ri-shield-check-line me-1 align-middle" aria-hidden="true" />
              ملف JSON غير مشفّر. الاستيراد يستبدل البيانات الحالية بعد التحقق من صحة الملف وحفظ نقطة استرداد محلية.
            </p>
          </Card>

          <Card>
            <CardHeader title="مخزن صور الإيصالات المنفصل" subtitle="افصل الصور عن ملف JSON لتسريع المزامنة وتصغير الحجم" icon="ri-image-2-line" />
            <div className="grid grid-cols-2 gap-2.5 text-center text-xs">
              <div className="rounded-xl bg-background-100 p-3">
                <p className="text-foreground-500">صور داخل JSON</p>
                <strong className="mt-1 block font-heading text-lg tabular-nums">{inlineStats.count}</strong>
                <span className="text-[11px] text-foreground-400 tabular-nums">{inlineStats.approxKb} KB</span>
              </div>
              <div className="rounded-xl bg-background-100 p-3">
                <p className="text-foreground-500">في مخزن IndexedDB</p>
                <strong className="mt-1 block font-heading text-lg tabular-nums text-primary-700">{blobCount}</strong>
                <span className="text-[11px] text-foreground-400">مفصول وخفيف</span>
              </div>
            </div>
            {inlineStats.count > 0 ? (
              <Button
                block
                className="mt-3"
                icon="ri-magic-line"
                disabled={migratingBlobs}
                onClick={async () => {
                  setMigratingBlobs(true);
                  try {
                    const { nextData, moved } = await detachInlineReceipts(data);
                    replaceDataDirect(nextData);
                    setBlobCount(await countReceiptBlobs());
                    setMessage({ type: "success", text: `تم ترحيل ${moved} صورة إلى مخزن IndexedDB مستقل لتصغير حجم المزامنة.` });
                  } catch {
                    setMessage({ type: "error", text: "تعذر ترحيل الصور إلى المخزن المنفصل." });
                  } finally {
                    setMigratingBlobs(false);
                  }
                }}
              >
                {migratingBlobs ? "جارٍ الترحيل…" : "فصل الصور لتسريع المزامنة"}
              </Button>
            ) : (
              <p className="mt-3 rounded-xl bg-income-soft px-3 py-2 text-xs text-income">
                <i className="ri-check-double-line me-1" aria-hidden="true" />
                بياناتك خفيفة ولا توجد صور مدمجة داخل ملف المزامنة.
              </p>
            )}
          </Card>
        </div>
      )}

      {tab === "sync" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="حالة البيانات والمزامنة" subtitle="ملخص المحفظة المشفّرة" icon="ri-cloud-line" />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-background-100 px-3 py-2">
                <p className="text-foreground-500">المعاملات</p>
                <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.transactions}</p>
              </div>
              <div className="rounded-xl bg-background-100 px-3 py-2">
                <p className="text-foreground-500">الحسابات</p>
                <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.accounts}</p>
              </div>
              <div className="rounded-xl bg-background-100 px-3 py-2">
                <p className="text-foreground-500">الديون</p>
                <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.debts}</p>
              </div>
              <div className="rounded-xl bg-background-100 px-3 py-2">
                <p className="text-foreground-500">الأهداف</p>
                <p className="mt-0.5 font-semibold tabular-nums text-foreground-950">{totals.goals}</p>
              </div>
            </div>
            <ul className="mt-3 space-y-1.5 text-[11px] leading-5 text-foreground-500">
              <li className="flex items-start gap-1.5"><i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />العملة الأساسية: الجنيه المصري (EGP) · تشفير محلي AES-GCM</li>
              <li className="flex items-start gap-1.5">
                <i className="ri-check-line mt-0.5 text-primary-600" aria-hidden="true" />
                {isCloudAuth ? `مزامنة سحابية مفعّلة عبر Supabase (${userEmail || "حسابك"})` : "التخزين محلي في متصفحك حاليًا"}
              </li>
              {isCloudAuth && (
                <li className="flex items-center justify-between gap-2 rounded-xl bg-background-100 px-3 py-2">
                  <span className="text-[11px] text-foreground-600">
                    {syncState === "synced" && lastSyncedAt ? `آخر مزامنة: ${formatDate(lastSyncedAt, true)}` : syncState === "syncing" ? "جاري المزامنة…" : syncError || "جاهز للمزامنة"}
                  </span>
                  <button type="button" onClick={() => void syncNow()} className="cursor-pointer rounded-lg bg-primary-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-primary-700">
                    مزامنة الآن
                  </button>
                </li>
              )}
            </ul>
          </Card>

          <Card className="border-expense-soft">
            <CardHeader title="منطقة الخطر" subtitle="إعادة ضبط بيانات التطبيق بالكامل" icon="ri-alert-line" />
            <p className="rounded-xl bg-expense-soft px-3 py-2.5 text-[11px] leading-5 text-expense">
              ستُمسح البيانات الحالية{isCloudAuth ? " من هذا الجهاز والسحابة والأجهزة المتزامنة" : " من هذا الجهاز"}. ستبقى نسخة الاسترداد السابقة قبل الحذف.
            </p>
            <Button variant="danger" icon="ri-delete-bin-7-line" block className="mt-3" onClick={() => setClearOpen(true)}>
              حذف جميع البيانات
            </Button>
          </Card>
        </div>
      )}

      <p className="mt-5 text-center text-[10px] text-foreground-400">
        مصروفاتي · إصدار 2.0 · إجمالي أموالك الحالي <span className="tabular-nums">{formatMoney(netWorth)}</span>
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
            <Button variant="outline" onClick={() => setPendingDelete(null)}>إلغاء</Button>
            <Button variant="danger" icon="ri-delete-bin-line" onClick={() => {
              if (pendingDelete) deleteCategory(pendingDelete.id);
              setPendingDelete(null);
              setMessage({ type: "success", text: "تم حذف التصنيف ونقل معاملاته." });
            }}>حذف</Button>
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
        description="تأكد من تنزيل نسخة احتياطية قبل المتابعة."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setClearOpen(false)}>إلغاء</Button>
            <Button variant="danger" icon="ri-delete-bin-7-line" onClick={() => {
              resetAll();
              setClearOpen(false);
              setMessage({ type: "success", text: "تمت إعادة ضبط البيانات الحالية." });
            }}>حذف كل شيء</Button>
          </>
        }
      >
        <ul className="space-y-2 rounded-xl border border-expense-soft bg-expense-soft/60 p-3 text-xs text-expense">
          <li className="flex items-center gap-1.5"><i className="ri-close-circle-line" aria-hidden="true" />سيتم حذف {totals.transactions} معاملة و{totals.accounts} حساب</li>
          <li className="flex items-center gap-1.5"><i className="ri-close-circle-line" aria-hidden="true" />سيتم حذف {totals.debts} دين و{totals.goals} هدف ادخار</li>
          <li className="flex items-center gap-1.5"><i className="ri-close-circle-line" aria-hidden="true" />ستُحذف كل الميزانيات وملخصات الشهور</li>
        </ul>
      </Modal>
    </>
  );
}
