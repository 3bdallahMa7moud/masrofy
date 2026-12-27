import { useMemo, useState, type FormEvent } from "react";
import type { AssetHolding, AssetKind, Installment } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import { Field, Input, Select } from "@/components/ui/Field";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { assetsTotals, installmentsSummary } from "@/lib/selectors";

type Tab = "installments" | "assets";

const ASSET_KINDS: { value: AssetKind; label: string; unit: string; icon: string; color: string }[] = [
  { value: "gold_21", label: "ذهب عيار 21", unit: "جرام", icon: "ri-coins-line", color: "#C48B2C" },
  { value: "gold_24", label: "ذهب عيار 24 (سبائك)", unit: "جرام", icon: "ri-vip-diamond-line", color: "#D49B2A" },
  { value: "gold_18", label: "ذهب عيار 18", unit: "جرام", icon: "ri-copper-coin-line", color: "#B8843B" },
  { value: "usd", label: "دولار أمريكي (USD)", unit: "دولار", icon: "ri-money-dollar-circle-line", color: "#2F7E6A" },
  { value: "eur", label: "يورو (EUR)", unit: "يورو", icon: "ri-money-euro-circle-line", color: "#3B82C4" },
  { value: "sar", label: "ريال سعودي (SAR)", unit: "ريال", icon: "ri-currency-line", color: "#3AA6A0" },
  { value: "other", label: "أصل آخر", unit: "وحدة", icon: "ri-safe-2-line", color: "#7C5CD6" },
];

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function WealthPage() {
  const {
    installments,
    assets,
    accounts,
    categories,
    addInstallment,
    payInstallmentNext,
    deleteInstallment,
    addAsset,
    updateAsset,
    updateAssetKindPrice,
    deleteAsset,
  } = useFinance();

  const [tab, setTab] = useState<Tab>("installments");
  const [notice, setNotice] = useState("");

  // Installment modal
  const [instOpen, setInstOpen] = useState(false);
  const [instTitle, setInstTitle] = useState("");
  const [instProvider, setInstProvider] = useState("");
  const [instAmount, setInstAmount] = useState("");
  const [instTotalCount, setInstTotalCount] = useState("6");
  const [instPaidCount, setInstPaidCount] = useState("0");
  const [instDueDate, setInstDueDate] = useState(todayYmd());
  const [instAccountId, setInstAccountId] = useState(accounts[0]?.id || "");
  const [instCategoryId, setInstCategoryId] = useState(categories[7]?.id || categories[0]?.id || "");
  const [pendingDeleteInst, setPendingDeleteInst] = useState<Installment | null>(null);

  // Asset modal
  const [assetOpen, setAssetOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetHolding | null>(null);
  const [assetName, setAssetName] = useState("");
  const [assetKind, setAssetKind] = useState<AssetKind>("gold_21");
  const [assetQty, setAssetQty] = useState("");
  const [assetUnit, setAssetUnit] = useState("جرام");
  const [assetBuyPrice, setAssetBuyPrice] = useState("");
  const [assetCurrentPrice, setAssetCurrentPrice] = useState("");
  const [assetNote, setAssetNote] = useState("");
  const [pendingDeleteAsset, setPendingDeleteAsset] = useState<AssetHolding | null>(null);

  // Quick price update modal
  const [priceModalKind, setPriceModalKind] = useState<AssetKind | null>(null);
  const [newKindPrice, setNewKindPrice] = useState("");

  const instSummary = useMemo(() => installmentsSummary(installments), [installments]);
  const assetSummary = useMemo(() => assetsTotals(assets), [assets]);

  const openInstModal = () => {
    setInstTitle("");
    setInstProvider("");
    setInstAmount("");
    setInstTotalCount("6");
    setInstPaidCount("0");
    setInstDueDate(todayYmd());
    setInstAccountId(accounts[0]?.id || "");
    setInstCategoryId(categories.find((c) => c.id === "shopping")?.id || categories[0]?.id || "");
    setInstOpen(true);
  };

  const handleSaveInst = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(instAmount);
    const total = Number(instTotalCount);
    const paid = Number(instPaidCount) || 0;
    if (!instTitle.trim() || !amount || !total || !instAccountId) return;
    addInstallment({
      title: instTitle,
      provider: instProvider,
      installmentAmount: amount,
      totalCount: total,
      paidCount: paid,
      nextDueDate: instDueDate,
      accountId: instAccountId,
      categoryId: instCategoryId,
    });
    setInstOpen(false);
    setNotice("تمت إضافة خطة التقسيط بنجاح.");
  };

  const handlePayNext = (item: Installment) => {
    if (payInstallmentNext(item.id)) {
      setNotice(`تم تسجيل القسط رقم ${item.paidCount + 1} من «${item.title}» (${formatMoney(item.installmentAmount)}).`);
    }
  };

  const openAssetCreate = () => {
    setEditingAsset(null);
    setAssetKind("gold_21");
    setAssetUnit("جرام");
    setAssetName("سبيكة / ذهب عيار 21");
    setAssetQty("");
    setAssetBuyPrice("");
    setAssetCurrentPrice("");
    setAssetNote("");
    setAssetOpen(true);
  };

  const openAssetEdit = (asset: AssetHolding) => {
    setEditingAsset(asset);
    setAssetKind(asset.kind);
    setAssetUnit(asset.unit);
    setAssetName(asset.name);
    setAssetQty(String(asset.quantity));
    setAssetBuyPrice(String(asset.buyPricePerUnit));
    setAssetCurrentPrice(String(asset.currentPricePerUnit));
    setAssetNote(asset.note || "");
    setAssetOpen(true);
  };

  const handleKindChange = (nextKind: AssetKind) => {
    setAssetKind(nextKind);
    const meta = ASSET_KINDS.find((k) => k.value === nextKind);
    if (meta) {
      setAssetUnit(meta.unit);
      if (!editingAsset) setAssetName(meta.label);
    }
  };

  const handleSaveAsset = (event: FormEvent) => {
    event.preventDefault();
    const qty = Number(assetQty);
    const buy = Number(assetBuyPrice) || 0;
    const current = Number(assetCurrentPrice) || buy;
    if (!assetName.trim() || !qty) return;
    const payload = {
      name: assetName,
      kind: assetKind,
      quantity: qty,
      unit: assetUnit,
      buyPricePerUnit: buy,
      currentPricePerUnit: current,
      note: assetNote,
    };
    if (editingAsset) updateAsset(editingAsset.id, payload);
    else addAsset(payload);
    setAssetOpen(false);
    setNotice(editingAsset ? "تم تحديث بيانات الأصل." : "تمت إضافة الأصل وحسابه ضمن صافي أموالك.");
  };

  const handleUpdateKindPrice = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(newKindPrice);
    if (!priceModalKind || !value) return;
    updateAssetKindPrice(priceModalKind, value);
    setPriceModalKind(null);
    setNotice("تم تحديث السعر الحالي لجميع الأصول من نفس النوع.");
  };

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name || "—";

  return (
    <>
      <PageHeader
        title="الأقساط والذهب والعملات"
        subtitle="تابع أقساطك الشهرية (فاليو، كريدت، جمعية) وقيمة مدخراتك من الذهب والعملات."
        actions={
          tab === "installments" ? (
            <Button icon="ri-add-line" onClick={openInstModal}>
              إضافة قسط
            </Button>
          ) : (
            <Button icon="ri-add-line" onClick={openAssetCreate}>
              إضافة ذهب / عملة
            </Button>
          )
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

      <div className="mb-4 flex w-full gap-1 rounded-xl bg-background-200/60 p-1 sm:w-fit">
        <button
          type="button"
          onClick={() => setTab("installments")}
          className={`flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:flex-none ${
            tab === "installments" ? "bg-background-50 text-foreground-950 shadow-sm" : "text-foreground-600"
          }`}
        >
          الأقساط الشهرية ({installments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("assets")}
          className={`flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:flex-none ${
            tab === "assets" ? "bg-background-50 text-foreground-950 shadow-sm" : "text-foreground-600"
          }`}
        >
          الذهب والعملات ({assets.length})
        </button>
      </div>

      {tab === "installments" ? (
        <>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
              <p className="text-xs text-foreground-500">إجمالي الأقساط المتبقية</p>
              <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-expense">
                {formatMoney(instSummary.remainingTotal)}
              </p>
            </div>
            <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
              <p className="text-xs text-foreground-500">العبء الشهري الحالي</p>
              <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-foreground-950">
                {formatMoney(instSummary.monthlyBurden)}
              </p>
            </div>
            <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
              <p className="text-xs text-foreground-500">أقساط نشطة</p>
              <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-primary-700 dark:text-primary-600">
                {instSummary.activeCount}
              </p>
            </div>
          </div>

          {installments.length ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {installments.map((item) => {
                const leftCount = Math.max(0, item.totalCount - item.paidCount);
                const done = leftCount === 0;
                const remainingMoney = leftCount * item.installmentAmount;
                const pct = Math.round((item.paidCount / item.totalCount) * 100);
                return (
                  <Card key={item.id}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-heading text-sm font-semibold text-foreground-950">{item.title}</p>
                        <p className="text-[11px] text-foreground-500">
                          {item.provider ? `${item.provider} · ` : ""}
                          {accountName(item.accountId)} · القسط {formatMoney(item.installmentAmount)}
                        </p>
                      </div>
                      {done ? (
                        <span className="rounded-full bg-income-soft px-2.5 py-1 text-[10px] font-medium text-income">
                          مكتمل
                        </span>
                      ) : (
                        <span className="rounded-full bg-background-100 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-foreground-700">
                          {item.paidCount} / {item.totalCount}
                        </span>
                      )}
                    </div>

                    <div className="mt-3">
                      <Progress
                        value={item.paidCount}
                        max={item.totalCount}
                        color={done ? "#2f8f6b" : "#c48b2c"}
                        heightClassName="h-2.5"
                      />
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-foreground-500">
                        <span>{pct}% مدفوع</span>
                        <span>
                          {done ? "لا توجد أقساط متبقية" : `متبقي ${leftCount} قسط (${formatMoney(remainingMoney)})`}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-background-100 pt-3">
                      <span className="text-[11px] text-foreground-500">
                        {done ? "تم السداد بالكامل" : `القسط القادم: ${formatDate(item.nextDueDate)}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!done ? (
                          <Button size="sm" icon="ri-hand-coin-line" onClick={() => handlePayNext(item)}>
                            دفع القسط ({item.paidCount + 1})
                          </Button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setPendingDeleteInst(item)}
                          aria-label={`حذف ${item.title}`}
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-foreground-400 hover:bg-expense-soft hover:text-expense"
                        >
                          <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon="ri-bank-card-2-line"
              title="لا توجد أقساط مسجلة"
              description="سجّل أقساط فاليو أو الكريدت كارد أو الجمعيات لتعرف التزامك الشهري ومتى ينتهي كل قسط."
              action={
                <Button icon="ri-add-line" onClick={openInstModal}>
                  إضافة أول قسط
                </Button>
              }
            />
          )}
        </>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
              <p className="text-xs text-foreground-500">القيمة الحالية</p>
              <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-primary-700 dark:text-primary-600">
                {formatMoney(assetSummary.value)}
              </p>
            </div>
            <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
              <p className="text-xs text-foreground-500">تكلفة الشراء</p>
              <p className="mt-2 font-heading text-xl font-semibold tabular-nums text-foreground-950">
                {formatMoney(assetSummary.cost)}
              </p>
            </div>
            <div className="rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card">
              <p className="text-xs text-foreground-500">الربح / الخسارة</p>
              <p
                className={`mt-2 font-heading text-xl font-semibold tabular-nums ${
                  assetSummary.profit >= 0 ? "text-income" : "text-expense"
                }`}
              >
                {assetSummary.profit >= 0 ? "+" : "−"}
                {formatMoney(Math.abs(assetSummary.profit))}
              </p>
            </div>
          </div>

          {assets.length ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {assets.map((asset) => {
                const meta = ASSET_KINDS.find((k) => k.value === asset.kind) || ASSET_KINDS[ASSET_KINDS.length - 1];
                const currentValue = asset.quantity * asset.currentPricePerUnit;
                const buyValue = asset.quantity * asset.buyPricePerUnit;
                const diff = currentValue - buyValue;
                const pct = buyValue > 0 ? (diff / buyValue) * 100 : 0;
                return (
                  <Card key={asset.id}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: `${meta.color}1f`, color: meta.color }}
                        >
                          <i className={`${meta.icon} text-lg`} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-heading text-sm font-semibold text-foreground-950">{asset.name}</p>
                          <p className="text-[11px] text-foreground-500">
                            {formatNumber(asset.quantity, 3)} {asset.unit} · {meta.label}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openAssetEdit(asset)}
                          aria-label={`تعديل ${asset.name}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-primary-700"
                        >
                          <i className="ri-edit-line text-sm" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteAsset(asset)}
                          aria-label={`حذف ${asset.name}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense"
                        >
                          <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-3 font-heading text-xl font-semibold tabular-nums text-foreground-950">
                      {formatMoney(currentValue)}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-foreground-500">
                        السعر الحالي: <strong className="tabular-nums">{formatMoney(asset.currentPricePerUnit)}</strong>
                      </span>
                      <span className={`font-semibold tabular-nums ${diff >= 0 ? "text-income" : "text-expense"}`}>
                        {diff >= 0 ? "+" : "−"}
                        {formatMoney(Math.abs(diff), { compact: true })} ({Math.abs(pct).toFixed(1)}%)
                      </span>
                    </div>

                    {asset.note ? (
                      <p className="mt-2 rounded-lg bg-background-100 px-2.5 py-1.5 text-[11px] text-foreground-600">
                        {asset.note}
                      </p>
                    ) : null}

                    <div className="mt-3 flex items-center justify-between border-t border-background-100 pt-2.5">
                      <span className="text-[10px] text-foreground-400">
                        شراء بـ {formatMoney(asset.buyPricePerUnit)}/{asset.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPriceModalKind(asset.kind);
                          setNewKindPrice(String(asset.currentPricePerUnit));
                        }}
                        className="cursor-pointer text-[11px] font-semibold text-primary-700 hover:underline"
                      >
                        تحديث السعر
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon="ri-coins-line"
              title="لا توجد مدخرات ذهب أو عملات بعد"
              description="أضف جرامات الذهب أو مدخراتك بالدولار والعملات الأجنبية ليتم حسابها تلقائيًا ضمن إجمالي أموالك."
              action={
                <Button icon="ri-add-line" onClick={openAssetCreate}>
                  إضافة أول أصل
                </Button>
              }
            />
          )}

          <p className="mt-4 rounded-xl bg-background-200/50 px-3 py-2.5 text-[11px] leading-5 text-foreground-600">
            <i className="ri-information-line me-1 align-middle" aria-hidden="true" />
            تُضاف القيمة الحالية للذهب والعملات تلقائيًا إلى «إجمالي الأموال التي أمتلكها» في لوحة التحكم، ويمكنك تحديث السعر في أي وقت بضغطة واحدة.
          </p>
        </>
      )}

      {/* Installment Create Modal */}
      <Modal
        open={instOpen}
        onClose={() => setInstOpen(false)}
        title="إضافة خطة تقسيط"
        footer={
          <>
            <Button variant="outline" onClick={() => setInstOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" form="inst-form" icon="ri-check-line">
              حفظ القسط
            </Button>
          </>
        }
      >
        <form id="inst-form" onSubmit={handleSaveInst} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="اسم القسط">
              <Input
                value={instTitle}
                onChange={(e) => setInstTitle(e.target.value)}
                placeholder="مثال: موبايل، جمعية"
                required
              />
            </Field>
            <Field label="الجهة (اختياري)">
              <Input
                value={instProvider}
                onChange={(e) => setInstProvider(e.target.value)}
                placeholder="مثال: فاليو، بنك مصر"
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="قيمة القسط (ج.م)">
              <Input
                type="number"
                min="1"
                step="any"
                value={instAmount}
                onChange={(e) => setInstAmount(e.target.value)}
                placeholder="0"
                required
              />
            </Field>
            <Field label="إجمالي الأقساط">
              <Input
                type="number"
                min="1"
                value={instTotalCount}
                onChange={(e) => setInstTotalCount(e.target.value)}
                required
              />
            </Field>
            <Field label="المدفوع بالفعل">
              <Input
                type="number"
                min="0"
                value={instPaidCount}
                onChange={(e) => setInstPaidCount(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="موعد القسط القادم">
              <Input type="date" value={instDueDate} onChange={(e) => setInstDueDate(e.target.value)} required />
            </Field>
            <Field label="حساب الدفع">
              <Select value={instAccountId} onChange={(e) => setInstAccountId(e.target.value)}>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="التصنيف">
              <Select value={instCategoryId} onChange={(e) => setInstCategoryId(e.target.value)}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </form>
      </Modal>

      {/* Asset Create/Edit Modal */}
      <Modal
        open={assetOpen}
        onClose={() => setAssetOpen(false)}
        title={editingAsset ? "تعديل أصل" : "إضافة ذهب أو عملة"}
        footer={
          <>
            <Button variant="outline" onClick={() => setAssetOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" form="asset-form" icon="ri-check-line">
              حفظ
            </Button>
          </>
        }
      >
        <form id="asset-form" onSubmit={handleSaveAsset} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="النوع">
              <Select value={assetKind} onChange={(e) => handleKindChange(e.target.value as AssetKind)}>
                {ASSET_KINDS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="الوصف">
              <Input value={assetName} onChange={(e) => setAssetName(e.target.value)} required />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`الكمية (${assetUnit})`}>
              <Input
                type="number"
                min="0.001"
                step="any"
                value={assetQty}
                onChange={(e) => setAssetQty(e.target.value)}
                placeholder="مثال: 5"
                required
              />
            </Field>
            <Field label="الوحدة">
              <Input value={assetUnit} onChange={(e) => setAssetUnit(e.target.value)} required />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`سعر الشراء للـ ${assetUnit} (ج.م)`}>
              <Input
                type="number"
                min="0"
                step="any"
                value={assetBuyPrice}
                onChange={(e) => setAssetBuyPrice(e.target.value)}
                placeholder="0"
                required
              />
            </Field>
            <Field label={`السعر الحالي للـ ${assetUnit} (ج.م)`}>
              <Input
                type="number"
                min="0"
                step="any"
                value={assetCurrentPrice}
                onChange={(e) => setAssetCurrentPrice(e.target.value)}
                placeholder="0"
                required
              />
            </Field>
          </div>

          <Field label="ملاحظة (اختياري)">
            <Input value={assetNote} onChange={(e) => setAssetNote(e.target.value)} placeholder="مكان الحفظ أو تفاصيل" />
          </Field>
        </form>
      </Modal>

      {/* Quick Kind Price Update Modal */}
      <Modal
        open={Boolean(priceModalKind)}
        onClose={() => setPriceModalKind(null)}
        title="تحديث السعر الحالي"
        description="سيتم تحديث السعر الحالي لجميع الأصول من هذا النوع فورًا."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPriceModalKind(null)}>
              إلغاء
            </Button>
            <Button type="submit" form="price-update-form" icon="ri-check-line">
              تحديث
            </Button>
          </>
        }
      >
        <form id="price-update-form" onSubmit={handleUpdateKindPrice}>
          <Field
            label={`السعر الجديد لـ ${ASSET_KINDS.find((k) => k.value === priceModalKind)?.label || ""} (ج.م)`}
          >
            <Input
              type="number"
              min="0.01"
              step="any"
              value={newKindPrice}
              onChange={(e) => setNewKindPrice(e.target.value)}
              required
            />
          </Field>
        </form>
      </Modal>

      {/* Delete Installment Modal */}
      <Modal
        open={Boolean(pendingDeleteInst)}
        onClose={() => setPendingDeleteInst(null)}
        title="حذف خطة التقسيط"
        description="لن تُحذف المعاملات المسجلة سابقًا، سيتم فقط حذف خطة التقسيط."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPendingDeleteInst(null)}>
              إلغاء
            </Button>
            <Button
              variant="danger"
              icon="ri-delete-bin-line"
              onClick={() => {
                if (pendingDeleteInst) deleteInstallment(pendingDeleteInst.id);
                setPendingDeleteInst(null);
              }}
            >
              حذف
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm text-foreground-700">
          {pendingDeleteInst?.title}
        </p>
      </Modal>

      {/* Delete Asset Modal */}
      <Modal
        open={Boolean(pendingDeleteAsset)}
        onClose={() => setPendingDeleteAsset(null)}
        title="حذف الأصل"
        description="سيتم إزالة هذا الأصل من قائمة مدخراتك وصافي أموالك."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPendingDeleteAsset(null)}>
              إلغاء
            </Button>
            <Button
              variant="danger"
              icon="ri-delete-bin-line"
              onClick={() => {
                if (pendingDeleteAsset) deleteAsset(pendingDeleteAsset.id);
                setPendingDeleteAsset(null);
              }}
            >
              حذف
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm text-foreground-700">
          {pendingDeleteAsset?.name}
        </p>
      </Modal>
    </>
  );
}
