import { localDay } from "@/lib/ledger";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AssetHolding, AssetKind, DisplayUnit, Gam3eya, Installment } from "@/types";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import Progress from "@/components/ui/Progress";
import { Field, Input, Select } from "@/components/ui/Field";
import { currentMonthKey, formatDate, formatMoney, formatNumber, monthLabel } from "@/lib/format";
import { assetsTotals, gam3eyasNetBalance, goalsTotal, installmentsSummary } from "@/lib/selectors";
import {
  computeInstallmentPayoffTimeline,
  computeNetWorthSeries,
  formatDisplayUnit,
  gam3eyaNextUnpaidMonth,
  gam3eyaPayoutMonth,
  gam3eyaSchedule,
  gam3eyaTotalPool,
  getDisplayUnitRate,
} from "@/lib/insights";
import { fetchMarketRates, priceForAssetKind, ratesToAssetMap, readCachedMarketRates, type MarketRates } from "@/lib/marketRates";

type Tab = "installments" | "assets" | "gam3eya";

const ASSET_KINDS: { value: AssetKind; label: string; unit: string; icon: string; color: string }[] = [
  { value: "gold_21", label: "ذهب عيار 21", unit: "جرام", icon: "ri-coins-line", color: "#C48B2C" },
  { value: "gold_24", label: "ذهب عيار 24 (سبائك)", unit: "جرام", icon: "ri-vip-diamond-line", color: "#D49B2A" },
  { value: "gold_18", label: "ذهب عيار 18", unit: "جرام", icon: "ri-copper-coin-line", color: "#B8843B" },
  { value: "usd", label: "دولار أمريكي (USD)", unit: "دولار", icon: "ri-money-dollar-circle-line", color: "#2F7E6A" },
  { value: "eur", label: "يورو (EUR)", unit: "يورو", icon: "ri-money-euro-circle-line", color: "#3B82C4" },
  { value: "sar", label: "ريال سعودي (SAR)", unit: "ريال", icon: "ri-currency-line", color: "#3AA6A0" },
  { value: "other", label: "أصل آخر", unit: "وحدة", icon: "ri-safe-2-line", color: "#7C5CD6" },
];

const DISPLAY_UNITS: { key: DisplayUnit; label: string }[] = [
  { key: "EGP", label: "EGP" },
  { key: "USD", label: "USD" },
  { key: "GOLD21", label: "ذهب 21" },
];

function Gam3eyaRing({ item }: { item: Gam3eya }) {
  const schedule = gam3eyaSchedule(item);
  const cx = 64;
  const cy = 64;
  const r = 46;
  const stepAngle = 360 / item.totalMembers;
  const gapDeg = Math.min(8, 60 / item.totalMembers);
  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  };

  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 128 128" className="h-full w-full" aria-hidden="true">
        {schedule.map((slot, idx) => {
          const start = idx * stepAngle + gapDeg / 2;
          const end = (idx + 1) * stepAngle - gapDeg / 2;
          const [x1, y1] = polar(start);
          const [x2, y2] = polar(end);
          const large = end - start > 180 ? 1 : 0;
          const color = slot.isMyTurn
            ? "#d4a853"
            : slot.isPaid
              ? "#36d3a3"
              : "var(--line)";
          return (
            <path
              key={slot.month}
              d={`M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`}
              fill="none"
              stroke={color}
              strokeWidth={slot.isMyTurn ? 11 : 8}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] text-foreground-500">الدور</span>
        <strong className="font-heading text-base font-bold tabular-nums text-foreground-950">
          {item.myTurn}/{item.totalMembers}
        </strong>
        <span className="text-[10px] tabular-nums text-foreground-500">
          {item.paidMonths.length} مدفوع
        </span>
      </div>
    </div>
  );
}

export default function WealthPage() {
  const {
    data,
    balances,
    goals,
    netWorth,
    installments,
    assets,
    gam3eyas,
    accounts,
    categories,
    addInstallment,
    payInstallmentNext,
    deleteInstallment,
    addAsset,
    updateAsset,
    updateAssetKindPrice,
    applyAssetMarketRates,
    deleteAsset,
    addGam3eya,
    payGam3eyaMonth,
    toggleGam3eyaReceived,
    deleteGam3eya,
    updatePreferences,
  } = useFinance();

  const [params, setParams] = useSearchParams();
  const initialTab = params.get("tab") === "assets" ? "assets" : params.get("tab") === "gam3eya" ? "gam3eya" : "installments";
  const [tab, setTabState] = useState<Tab>(initialTab);
  const setTab = (next: Tab) => {
    setTabState(next);
    setParams(next === "installments" ? {} : { tab: next }, { replace: true });
  };
  const [notice, setNotice] = useState("");
  const unit: DisplayUnit = data.settings.displayUnit || "EGP";
  const unitMeta = getDisplayUnitRate(assets, unit);
  const money = (egp: number) => formatDisplayUnit(egp, unit, assets);

  // Installment modal
  const [instOpen, setInstOpen] = useState(false);
  const [instTitle, setInstTitle] = useState("");
  const [instProvider, setInstProvider] = useState("");
  const [instAmount, setInstAmount] = useState("");
  const [instTotalCount, setInstTotalCount] = useState("6");
  const [instPaidCount, setInstPaidCount] = useState("0");
  const [instDueDate, setInstDueDate] = useState(localDay());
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
  const [buyTouched, setBuyTouched] = useState(false);
  const [autoPriceLoading, setAutoPriceLoading] = useState(false);
  const [assetNote, setAssetNote] = useState("");
  const [pendingDeleteAsset, setPendingDeleteAsset] = useState<AssetHolding | null>(null);

  // Gam3eya modal
  const [gamOpen, setGamOpen] = useState(false);
  const [gamName, setGamName] = useState("");
  const [gamShare, setGamShare] = useState("");
  const [gamMembers, setGamMembers] = useState("10");
  const [gamTurn, setGamTurn] = useState("5");
  const [gamStart, setGamStart] = useState(currentMonthKey());
  const [gamAccountId, setGamAccountId] = useState(accounts[0]?.id || "");
  const [gamNote, setGamNote] = useState("");
  const [pendingDeleteGam, setPendingDeleteGam] = useState<Gam3eya | null>(null);

  // Quick price update modal
  const [priceModalKind, setPriceModalKind] = useState<AssetKind | null>(null);
  const [newKindPrice, setNewKindPrice] = useState("");

  // Live market rates modal (Supabase Edge Function -> direct fallback)
  const [ratesOpen, setRatesOpen] = useState(false);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [ratesError, setRatesError] = useState("");
  const [fetchedRates, setFetchedRates] = useState<MarketRates | null>(() => readCachedMarketRates());
  const [draftRates, setDraftRates] = useState<Record<"gold_24" | "gold_21" | "gold_18" | "usd" | "eur" | "sar", string>>({
    gold_24: "", gold_21: "", gold_18: "", usd: "", eur: "", sar: "",
  });
  const [saghahSpread, setSaghahSpread] = useState("0");

  // Warm cache quietly in background so Add Asset modal auto-fills instantly
  useEffect(() => {
    if (fetchedRates) return;
    let alive = true;
    void fetchMarketRates().then((r) => { if (alive) setFetchedRates(r); }).catch(() => undefined);
    return () => { alive = false; };
  }, [fetchedRates]);

  const openMarketRates = async (force = false) => {
    setRatesOpen(true);
    setRatesLoading(true);
    setRatesError("");
    try {
      const rates = await fetchMarketRates(force);
      setFetchedRates(rates);
      setSaghahSpread("0");
      setDraftRates({
        gold_24: String(rates.gold_24),
        gold_21: String(rates.gold_21),
        gold_18: String(rates.gold_18),
        usd: String(rates.usd),
        eur: String(rates.eur),
        sar: String(rates.sar),
      });
    } catch (err) {
      setRatesError(err instanceof Error ? err.message : "تعذر جلب الأسعار.");
    } finally {
      setRatesLoading(false);
    }
  };

  const applyFetchedRates = (event: FormEvent) => {
    event.preventDefault();
    const spread = Number(saghahSpread) || 0;
    const count = applyAssetMarketRates(
      ratesToAssetMap({
        gold_24: (Number(draftRates.gold_24) || 0) + spread,
        gold_21: (Number(draftRates.gold_21) || 0) + spread,
        gold_18: (Number(draftRates.gold_18) || 0) + spread,
        usd: Number(draftRates.usd) || 0,
        eur: Number(draftRates.eur) || 0,
        sar: Number(draftRates.sar) || 0,
      }),
    );
    setRatesOpen(false);
    setNotice(count > 0 ? `تم تحديث ${count} أصول بأحدث أسعار السوق وتسجيلها في السجل التاريخي.` : "تم جلب الأسعار — أضف أصلاً من الذهب أو العملات ليتم تحديثه تلقائياً.");
  };

  const instSummary = useMemo(() => installmentsSummary(installments), [installments]);
  const assetSummary = useMemo(() => assetsTotals(assets), [assets]);
  const payoff = useMemo(() => computeInstallmentPayoffTimeline(installments), [installments]);
  const nwSeries = useMemo(() => computeNetWorthSeries(data, 12), [data]);

  const composition = useMemo(() => {
    const liquid = Math.max(0, Object.values(balances).reduce((s, v) => s + v, 0));
    const goldVal = assets.filter((a) => a.kind.startsWith("gold_")).reduce((s, a) => s + a.quantity * a.currentPricePerUnit, 0);
    const fxVal = Math.max(0, assetSummary.value - goldVal);
    const goalsVal = Math.max(0, goalsTotal(goals));
    const gamVal = Math.max(0, gam3eyasNetBalance(gam3eyas));
    const total = Math.max(1, liquid + goldVal + fxVal + goalsVal + gamVal);
    return [
      { key: "gold", label: "الذهب", val: goldVal, color: "#D4A853", pct: (goldVal / total) * 100 },
      { key: "fx", label: "العملات والأصول", val: fxVal, color: "#36D3A3", pct: (fxVal / total) * 100 },
      { key: "liquid", label: "السيولة", val: liquid, color: "#2BA8B5", pct: (liquid / total) * 100 },
      { key: "goals", label: "الأهداف والجمعيات", val: goalsVal + gamVal, color: "#6E7BFF", pct: ((goalsVal + gamVal) / total) * 100 },
    ].filter((seg) => seg.val > 0);
  }, [balances, assets, assetSummary.value, goals, gam3eyas]);

  const openInstModal = () => {
    setInstTitle("");
    setInstProvider("");
    setInstAmount("");
    setInstTotalCount("6");
    setInstPaidCount("0");
    setInstDueDate(localDay());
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

  const fillPriceForKind = (kind: AssetKind, rates: MarketRates | null, allowFillBuy: boolean) => {
    const live = priceForAssetKind(rates, kind);
    const existing = assets.find((a) => a.kind === kind && a.currentPricePerUnit > 0)?.currentPricePerUnit ?? null;
    const picked = live ?? existing;
    if (picked) {
      setAssetCurrentPrice(String(picked));
      if (allowFillBuy) setAssetBuyPrice(String(picked));
    } else {
      setAssetCurrentPrice("");
      if (allowFillBuy) setAssetBuyPrice("");
    }
  };

  const openAssetCreate = () => {
    setEditingAsset(null);
    const initialKind: AssetKind = "gold_21";
    setAssetKind(initialKind);
    setAssetUnit("جرام");
    setAssetName("سبيكة / ذهب عيار 21");
    setAssetQty("");
    setBuyTouched(false);
    setAssetNote("");
    fillPriceForKind(initialKind, fetchedRates, true);
    setAssetOpen(true);
    if (!fetchedRates) {
      setAutoPriceLoading(true);
      void fetchMarketRates()
        .then((r) => setFetchedRates(r))
        .catch(() => undefined)
        .finally(() => setAutoPriceLoading(false));
    }
  };

  useEffect(() => {
    if (!assetOpen || editingAsset || !fetchedRates) return;
    if (!assetCurrentPrice) {
      fillPriceForKind(assetKind, fetchedRates, !buyTouched);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchedRates, assetOpen]);

  const openAssetEdit = (asset: AssetHolding) => {
    setEditingAsset(asset);
    setAssetKind(asset.kind);
    setAssetUnit(asset.unit);
    setAssetName(asset.name);
    setAssetQty(String(asset.quantity));
    setAssetBuyPrice(String(asset.buyPricePerUnit));
    setAssetCurrentPrice(String(asset.currentPricePerUnit));
    setBuyTouched(true);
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
    if (!editingAsset) {
      fillPriceForKind(nextKind, fetchedRates, !buyTouched);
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

  const handleSaveGam3eya = (event: FormEvent) => {
    event.preventDefault();
    const share = Number(gamShare);
    const members = Number(gamMembers);
    const turn = Number(gamTurn);
    if (!gamName.trim() || !share || !members || !turn || !gamAccountId) return;
    addGam3eya({
      name: gamName,
      monthlyShare: share,
      totalMembers: members,
      myTurn: turn,
      startMonth: gamStart,
      accountId: gamAccountId,
      note: gamNote,
    });
    setGamOpen(false);
    setNotice("تمت إضافة الجمعية بنجاح.");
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
        title="الثروة والالتزامات"
        subtitle="الذهب والعملات، خطط التحرر من الأقساط، وتتبع الجمعيات الشهرية."
        actions={
          <>
            <div className="section-tabs flex rounded-xl p-1" role="group" aria-label="عملة عرض الثروة">
              {DISPLAY_UNITS.map((u) => (
                <button
                  key={u.key}
                  type="button"
                  aria-pressed={unit === u.key}
                  onClick={() => updatePreferences({ displayUnit: u.key })}
                  className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                >
                  {u.label}
                </button>
              ))}
            </div>
            <Button variant="outline" icon="ri-refresh-line" onClick={() => void openMarketRates()}>
              أسعار السوق
            </Button>
            {tab === "installments" ? (
              <Button icon="ri-add-line" onClick={openInstModal}>إضافة قسط</Button>
            ) : tab === "assets" ? (
              <Button icon="ri-add-line" onClick={openAssetCreate}>إضافة ذهب / عملة</Button>
            ) : (
              <Button icon="ri-add-line" onClick={() => { setGamName(""); setGamShare(""); setGamAccountId(accounts[0]?.id || ""); setGamOpen(true); }}>إضافة جمعية</Button>
            )}
          </>
        }
      />

      {/* Wealth Hero Composition Card */}
      <section className="wealth-hero mb-4">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-[#cbeee2]">صافي الثروة الإجمالي</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <strong className="font-heading text-3xl font-extrabold tabular-nums sm:text-4xl">
                {money(netWorth)}
              </strong>
              {unit !== "EGP" && (
                <span className="text-xs text-[#cdeee2] tabular-nums">
                  ({formatMoney(netWorth)} · {!unitMeta.hasRate ? "سعر تقديري" : `1 = ${formatMoney(unitMeta.rate)}`})
                </span>
              )}
            </div>
            <div className="wealth-bar mt-4">
              {composition.map((seg) => (
                <span key={seg.key} style={{ width: `${seg.pct}%`, backgroundColor: seg.color }} title={`${seg.label}: ${formatMoney(seg.val)}`} />
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#d6f3e9]">
              {composition.map((seg) => (
                <span key={seg.key} className="inline-flex items-center gap-1.5">
                  <i className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: seg.color }} />
                  {seg.label} <strong className="tabular-nums">{Math.round(seg.pct)}%</strong>
                </span>
              ))}
            </div>
          </div>

          <div className="h-[112px] w-full lg:col-span-5" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={nwSeries} margin={{ top: 6, right: 6, left: 6, bottom: 0 }}>
                <defs>
                  <linearGradient id="nwHeroGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#36d3a3" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="#36d3a3" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#9bc9bc" }} tickLine={false} axisLine={false} interval={3} />
                <Tooltip
                  formatter={(v) => [formatMoney(Number(v)), "صافي الثروة"]}
                  contentStyle={{ borderRadius: 10, background: "#0b2421", border: "1px solid #265952", color: "#fff", fontSize: 12 }}
                />
                <Area type="monotone" dataKey="value" stroke="#36d3a3" strokeWidth={2.4} fill="url(#nwHeroGrad)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-3 py-2 text-xs text-primary-800">
          <span className="tabular-nums">{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="إغلاق" className="cursor-pointer">
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="section-tabs mb-4 flex w-full gap-1 rounded-xl p-1 sm:w-fit">
        <button type="button" aria-pressed={tab === "installments"} onClick={() => setTab("installments")} className="flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium sm:flex-none">
          الأقساط ({installments.length})
        </button>
        <button type="button" aria-pressed={tab === "assets"} onClick={() => setTab("assets")} className="flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium sm:flex-none">
          الذهب والعملات ({assets.length})
        </button>
        <button type="button" aria-pressed={tab === "gam3eya"} onClick={() => setTab("gam3eya")} className="flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-medium sm:flex-none">
          الجمعيات ({gam3eyas.length})
        </button>
      </div>

      {tab === "installments" ? (
        <>
          <section className="section-stats triple mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="إجمالي الأقساط المتبقية" value={money(instSummary.remainingTotal)} tone="expense" icon="ri-bank-card-2-line" />
            <StatCard label="العبء الشهري الحالي" value={money(instSummary.monthlyBurden)} tone="accent" icon="ri-calendar-check-line" />
            <StatCard label="تحرر كامل من الأقساط" value={payoff.debtFreeMonth ? monthLabel(payoff.debtFreeMonth) : "لا توجد أقساط"} tone="income" icon="ri-trophy-line" />
          </section>

          {payoff.plans.length > 0 && (
            <Card className="mb-4">
              <CardHeader
                title="مخطط التحرر من الأقساط"
                subtitle={`عند انتهاء الأقساط سيتحرر ${formatMoney(payoff.monthlyFreedAtEnd)} شهرياً من دخلك`}
                icon="ri-bar-chart-2-line"
                action={
                  payoff.debtFreeMonth && (
                    <span className="rounded-full bg-income-soft px-3 py-1 text-xs font-semibold text-income">
                      تحرر كامل · {monthLabel(payoff.debtFreeMonth)}
                    </span>
                  )
                }
              />
              <div className="h-[230px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={payoff.rows.map((r) => ({ label: r.label, ...r.byPlan }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 4" stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                    <Tooltip formatter={(v) => formatMoney(Number(v))} contentStyle={{ borderRadius: 12, background: "var(--paper)", borderColor: "var(--line)", fontSize: 12 }} />
                    {payoff.plans.map((p, idx) => (
                      <Bar
                        key={p.id}
                        dataKey={p.id}
                        name={p.title}
                        stackId="inst"
                        fill={p.color}
                        radius={idx === payoff.plans.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                        isAnimationActive={false}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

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
                          {accountName(item.accountId)} · القسط <span className="tabular-nums">{formatMoney(item.installmentAmount)}</span>
                        </p>
                      </div>
                      {done ? (
                        <span className="rounded-full bg-income-soft px-2.5 py-1 text-[10px] font-medium text-income">مكتمل</span>
                      ) : (
                        <span className="rounded-full bg-background-100 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-foreground-700">
                          {item.paidCount} / {item.totalCount}
                        </span>
                      )}
                    </div>
                    <div className="mt-3">
                      <Progress value={item.paidCount} max={item.totalCount} color={done ? "#2f8f6b" : "#c48b2c"} heightClassName="h-2.5" />
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-foreground-500">
                        <span>{pct}% مدفوع</span>
                        <span className="tabular-nums">{done ? "لا توجد أقساط متبقية" : `متبقي ${leftCount} قسط (${formatMoney(remainingMoney)})`}</span>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-background-100 pt-3">
                      <span className="text-[11px] text-foreground-500">{done ? "تم السداد بالكامل" : `القسط القادم: ${formatDate(item.nextDueDate)}`}</span>
                      <div className="flex items-center gap-1.5">
                        {!done && (
                          <Button size="sm" icon="ri-hand-coin-line" onClick={() => { if (payInstallmentNext(item.id)) setNotice(""); }}>
                            دفع القسط ({item.paidCount + 1})
                          </Button>
                        )}
                        <button type="button" onClick={() => setPendingDeleteInst(item)} aria-label={`حذف ${item.title}`} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-foreground-400 hover:bg-expense-soft hover:text-expense">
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
              description="سجّل أقساط فاليو أو الكريدت كارد لتعرف التزامك الشهري وتاريخ تحررك الكامل."
              action={<Button icon="ri-add-line" onClick={openInstModal}>إضافة أول قسط</Button>}
            />
          )}
        </>
      ) : tab === "assets" ? (
        <>
          <section className="section-stats triple mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="القيمة الحالية" value={money(assetSummary.value)} tone="primary" icon="ri-coins-line" />
            <StatCard label="تكلفة الشراء" value={money(assetSummary.cost)} tone="accent" icon="ri-price-tag-3-line" />
            <StatCard label="الربح / الخسارة" value={money(assetSummary.profit)} tone={assetSummary.profit >= 0 ? "income" : "expense"} icon="ri-line-chart-line" />
          </section>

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
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${meta.color}1f`, color: meta.color }}>
                          <i className={`${meta.icon} text-lg`} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-heading text-sm font-semibold text-foreground-950">{asset.name}</p>
                          <p className="text-[11px] text-foreground-500">{formatNumber(asset.quantity, 3)} {asset.unit} · {meta.label}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => openAssetEdit(asset)} aria-label={`تعديل ${asset.name}`} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-primary-700">
                          <i className="ri-edit-line text-sm" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => setPendingDeleteAsset(asset)} aria-label={`حذف ${asset.name}`} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense">
                          <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-3 font-heading text-xl font-semibold tabular-nums text-foreground-950">{money(currentValue)}</p>
                    {asset.priceHistory && asset.priceHistory.length >= 2 && (() => {
                      const vals = asset.priceHistory.map((p) => p.price);
                      const min = Math.min(...vals);
                      const max = Math.max(...vals);
                      const span = Math.max(max - min, 1);
                      const pts = vals.map((v, idx) => `${((idx / (vals.length - 1)) * 120).toFixed(1)},${(26 - ((v - min) / span) * 22).toFixed(1)}`).join(" ");
                      return (
                        <div className="mt-2 flex items-center gap-2" dir="ltr">
                          <svg viewBox="0 0 120 28" className="h-7 w-28" aria-label="سجل تغير السعر">
                            <polyline fill="none" stroke={vals[vals.length - 1] >= vals[0] ? "#129a73" : "#d95b43"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
                          </svg>
                          <span className="text-[10px] text-foreground-400" dir="rtl">{asset.priceHistory.length} قراءات سعرية</span>
                        </div>
                      );
                    })()}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-foreground-500">السعر الحالي: <strong className="tabular-nums">{formatMoney(asset.currentPricePerUnit)}</strong></span>
                      <span className={`font-semibold tabular-nums ${diff >= 0 ? "text-income" : "text-expense"}`}>
                        {diff >= 0 ? "+" : "−"}{formatMoney(Math.abs(diff), { compact: true })} ({Math.abs(pct).toFixed(1)}%)
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-background-100 pt-2.5">
                      <span className="text-[10px] text-foreground-400">شراء بـ <span className="tabular-nums">{formatMoney(asset.buyPricePerUnit)}</span>/{asset.unit}</span>
                      <button type="button" onClick={() => { setPriceModalKind(asset.kind); setNewKindPrice(String(asset.currentPricePerUnit)); }} className="cursor-pointer text-[11px] font-semibold text-primary-700 hover:underline">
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
              description="أضف جرامات الذهب أو مدخراتك بالدولار والعملات الأجنبية لحسابها تلقائيًا ضمن صافي ثروتك."
              action={<Button icon="ri-add-line" onClick={openAssetCreate}>إضافة أول أصل</Button>}
            />
          )}
        </>
      ) : (
        <>
          <section className="section-stats triple mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="صافي رصيد الجمعيات" value={money(gam3eyasNetBalance(gam3eyas))} tone="primary" icon="ri-donut-chart-line" />
            <StatCard label="إجمالي السهم الشهري" value={money(gam3eyas.filter((g) => g.paidMonths.length < g.totalMembers).reduce((s, g) => s + g.monthlyShare, 0))} tone="accent" icon="ri-calendar-event-line" />
            <StatCard label="جمعيات نشطة" value={String(gam3eyas.filter((g) => g.paidMonths.length < g.totalMembers).length)} tone="income" icon="ri-group-line" />
          </section>

          {gam3eyas.length ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {gam3eyas.map((g) => {
                const nextMonth = gam3eyaNextUnpaidMonth(g);
                const pool = gam3eyaTotalPool(g);
                const payoutMonth = gam3eyaPayoutMonth(g);
                return (
                  <Card key={g.id} className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <Gam3eyaRing item={g} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-heading text-base font-bold text-foreground-950">{g.name}</p>
                          <p className="text-xs text-foreground-500">
                            {accountName(g.accountId)} · السهم <strong className="tabular-nums">{formatMoney(g.monthlyShare)}</strong>
                          </p>
                        </div>
                        <button type="button" onClick={() => setPendingDeleteGam(g)} aria-label={`حذف ${g.name}`} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-400 hover:bg-expense-soft hover:text-expense">
                          <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
                        <span className="rounded-full bg-[#f7efdc] px-2.5 py-1 font-semibold text-[#9a7223] dark:bg-[#e0b45a]/20 dark:text-[#e0b45a]">
                          قيمة القبض: {formatMoney(pool)}
                        </span>
                        <span className="rounded-full bg-background-100 px-2.5 py-1 text-foreground-600">
                          موعد دورك: {monthLabel(payoutMonth)}
                        </span>
                        {g.received && (
                          <span className="rounded-full bg-income-soft px-2.5 py-1 font-semibold text-income">تم القبض ✓</span>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {nextMonth ? (
                          <Button size="sm" icon="ri-check-double-line" onClick={() => payGam3eyaMonth(g.id, nextMonth)}>
                            دفع {monthLabel(nextMonth)}
                          </Button>
                        ) : (
                          <span className="inline-flex items-center rounded-lg bg-income-soft px-3 py-1.5 text-xs font-semibold text-income">مكتملة بالكامل</span>
                        )}
                        <Button size="sm" variant={g.received ? "outline" : "secondary"} icon={g.received ? "ri-arrow-go-back-line" : "ri-hand-coin-line"} onClick={() => toggleGam3eyaReceived(g.id)}>
                          {g.received ? "إلغاء القبض" : "تسجيل القبض"}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon="ri-donut-chart-line"
              title="لا توجد جمعيات مسجلة"
              description="سجّل جمعياتك الشهرية لمتابعة دور القبض والسهم الشهري وتأثيرها التلقائي على صافي ثروتك."
              action={<Button icon="ri-add-line" onClick={() => { setGamName(""); setGamShare(""); setGamAccountId(accounts[0]?.id || ""); setGamOpen(true); }}>إضافة أول جمعية</Button>}
            />
          )}
        </>
      )}

      {/* Installment Modal */}
      <Modal open={instOpen} onClose={() => setInstOpen(false)} title="إضافة خطة تقسيط"
        footer={<><Button variant="outline" onClick={() => setInstOpen(false)}>إلغاء</Button><Button type="submit" form="inst-form" icon="ri-check-line">حفظ القسط</Button></>}>
        <form id="inst-form" onSubmit={handleSaveInst} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="اسم القسط"><Input value={instTitle} onChange={(e) => setInstTitle(e.target.value)} placeholder="مثال: موبايل، أجهزة" required /></Field>
            <Field label="الجهة (اختياري)"><Input value={instProvider} onChange={(e) => setInstProvider(e.target.value)} placeholder="مثال: فاليو، بنك مصر" /></Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="قيمة القسط (ج.م)"><Input type="number" min="1" step="any" value={instAmount} onChange={(e) => setInstAmount(e.target.value)} required /></Field>
            <Field label="إجمالي الأقساط"><Input type="number" min="1" value={instTotalCount} onChange={(e) => setInstTotalCount(e.target.value)} required /></Field>
            <Field label="المدفوع بالفعل"><Input type="number" min="0" value={instPaidCount} onChange={(e) => setInstPaidCount(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="موعد القسط القادم"><Input type="date" value={instDueDate} onChange={(e) => setInstDueDate(e.target.value)} required /></Field>
            <Field label="حساب الدفع"><Select value={instAccountId} onChange={(e) => setInstAccountId(e.target.value)}>{accounts.map((acc) => <option key={acc.id} value={acc.id}>{acc.name}</option>)}</Select></Field>
            <Field label="التصنيف"><Select value={instCategoryId} onChange={(e) => setInstCategoryId(e.target.value)}>{categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}</Select></Field>
          </div>
        </form>
      </Modal>

      {/* Asset Modal */}
      <Modal open={assetOpen} onClose={() => setAssetOpen(false)} title={editingAsset ? "تعديل أصل" : "إضافة ذهب أو عملة"}
        footer={<><Button variant="outline" onClick={() => setAssetOpen(false)}>إلغاء</Button><Button type="submit" form="asset-form" icon="ri-check-line">حفظ</Button></>}>
        <form id="asset-form" onSubmit={handleSaveAsset} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="النوع"><Select value={assetKind} onChange={(e) => handleKindChange(e.target.value as AssetKind)}>{ASSET_KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field>
            <Field label="الوصف"><Input value={assetName} onChange={(e) => setAssetName(e.target.value)} required /></Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`الكمية (${assetUnit})`}><Input type="number" min="0.001" step="any" value={assetQty} onChange={(e) => setAssetQty(e.target.value)} required /></Field>
            <Field label="الوحدة"><Input value={assetUnit} onChange={(e) => setAssetUnit(e.target.value)} required /></Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`سعر الشراء للـ ${assetUnit} (ج.م)`} hint="عدّله لو اشتريت بسعر قديم">
              <Input
                type="number"
                min="0"
                step="any"
                value={assetBuyPrice}
                onChange={(e) => { setBuyTouched(true); setAssetBuyPrice(e.target.value); }}
                required
              />
            </Field>
            <Field label={`السعر الحالي للـ ${assetUnit} (ج.م)`} hint={autoPriceLoading ? "جارٍ جلب سعر السوق…" : undefined}>
              <Input type="number" min="0" step="any" value={assetCurrentPrice} onChange={(e) => setAssetCurrentPrice(e.target.value)} required />
            </Field>
          </div>
          <Field label="ملاحظة (اختياري)"><Input value={assetNote} onChange={(e) => setAssetNote(e.target.value)} /></Field>
        </form>
      </Modal>

      {/* Gam3eya Modal */}
      <Modal open={gamOpen} onClose={() => setGamOpen(false)} title="إضافة جمعية جديدة"
        description="تُحسب الأسهم المدفوعة كرصيد لك قبل القبض، وكالتزام متبقي بعد القبض للحفاظ على دقة صافي الثروة."
        footer={<><Button variant="outline" onClick={() => setGamOpen(false)}>إلغاء</Button><Button type="submit" form="gam-form" icon="ri-check-line">حفظ الجمعية</Button></>}>
        <form id="gam-form" onSubmit={handleSaveGam3eya} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="اسم الجمعية"><Input value={gamName} onChange={(e) => setGamName(e.target.value)} placeholder="مثال: جمعية الشغل" required /></Field>
            <Field label="قيمة السهم الشهري (ج.م)"><Input type="number" min="1" step="any" value={gamShare} onChange={(e) => setGamShare(e.target.value)} required /></Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="عدد الشهور/الأفراد"><Input type="number" min="2" max="60" value={gamMembers} onChange={(e) => setGamMembers(e.target.value)} required /></Field>
            <Field label="ترتيب دورك"><Input type="number" min="1" max={Number(gamMembers) || 60} value={gamTurn} onChange={(e) => setGamTurn(e.target.value)} required /></Field>
            <Field label="شهر البداية"><Input type="month" value={gamStart} onChange={(e) => setGamStart(e.target.value)} required /></Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="الحساب"><Select value={gamAccountId} onChange={(e) => setGamAccountId(e.target.value)}>{accounts.map((acc) => <option key={acc.id} value={acc.id}>{acc.name}</option>)}</Select></Field>
            <Field label="ملاحظة (اختياري)"><Input value={gamNote} onChange={(e) => setGamNote(e.target.value)} /></Field>
          </div>
        </form>
      </Modal>

      {/* Live Market Rates Modal */}
      <Modal
        open={ratesOpen}
        onClose={() => setRatesOpen(false)}
        title="تحديث أسعار الذهب والعملات"
        description="تُجلب الأسعار عبر Supabase Edge Function (أو مباشرة عالمياً كاحتياطي). يمكنك تعديل أي سعر أو إضافة فرق الصاغة المحلي قبل التطبيق."
        footer={
          <>
            <Button variant="outline" onClick={() => setRatesOpen(false)}>إلغاء</Button>
            <Button variant="outline" icon="ri-refresh-line" disabled={ratesLoading} onClick={() => void openMarketRates(true)}>إعادة الجلب</Button>
            <Button type="submit" form="market-rates-form" icon="ri-check-line" disabled={ratesLoading || !draftRates.usd}>
              تطبيق على أصولي
            </Button>
          </>
        }
      >
        {ratesLoading ? (
          <p role="status" className="py-8 text-center text-sm text-foreground-500">جارٍ جلب أسعار الذهب والعملات…</p>
        ) : ratesError ? (
          <p role="alert" className="rounded-xl bg-expense-soft p-3 text-xs text-expense">{ratesError}</p>
        ) : (
          <form id="market-rates-form" onSubmit={applyFetchedRates} className="space-y-3">
            {fetchedRates && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-50 px-3 py-2 text-[11px] text-primary-800">
                <span>
                  المصدر: <strong>{fetchedRates.source === "supabase" ? "سحابي Supabase" : "مباشر عالمي"}</strong>
                  {fetchedRates.cached ? " (مخبأ)" : ""} · الأونصة: <span className="tabular-nums">${formatNumber(fetchedRates.xauUsd)}</span>
                </span>
                <span>{formatDate(fetchedRates.updatedAt, true)}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {([
                ["gold_24", "ذهب 24 (جم)"],
                ["gold_21", "ذهب 21 (جم)"],
                ["gold_18", "ذهب 18 (جم)"],
                ["usd", "دولار (USD)"],
                ["eur", "يورو (EUR)"],
                ["sar", "ريال (SAR)"],
              ] as const).map(([key, label]) => (
                <Field key={key} label={label}>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={draftRates[key]}
                    onChange={(e) => setDraftRates((prev) => ({ ...prev, [key]: e.target.value }))}
                  />
                </Field>
              ))}
            </div>
            <Field label="فرق الصاغة المحلي الاختياري (+ / − ج.م لكل جرام ذهب)">
              <Input type="number" step="any" value={saghahSpread} onChange={(e) => setSaghahSpread(e.target.value)} placeholder="0" />
            </Field>
          </form>
        )}
      </Modal>

      {/* Price Update Modal */}
      <Modal open={Boolean(priceModalKind)} onClose={() => setPriceModalKind(null)} title="تحديث السعر الحالي" size="sm"
        footer={<><Button variant="outline" onClick={() => setPriceModalKind(null)}>إلغاء</Button><Button type="submit" form="price-update-form" icon="ri-check-line">تحديث</Button></>}>
        <form id="price-update-form" onSubmit={handleUpdateKindPrice}>
          <Field label={`السعر الجديد لـ ${ASSET_KINDS.find((k) => k.value === priceModalKind)?.label || ""} (ج.م)`}>
            <Input type="number" min="0.01" step="any" value={newKindPrice} onChange={(e) => setNewKindPrice(e.target.value)} required />
          </Field>
        </form>
      </Modal>

      {/* Delete Modals */}
      <Modal open={Boolean(pendingDeleteInst)} onClose={() => setPendingDeleteInst(null)} title="حذف خطة التقسيط" size="sm"
        footer={<><Button variant="outline" onClick={() => setPendingDeleteInst(null)}>إلغاء</Button><Button variant="danger" onClick={() => { if (pendingDeleteInst) deleteInstallment(pendingDeleteInst.id); setPendingDeleteInst(null); }}>حذف</Button></>}>
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm">{pendingDeleteInst?.title}</p>
      </Modal>
      <Modal open={Boolean(pendingDeleteAsset)} onClose={() => setPendingDeleteAsset(null)} title="حذف الأصل" size="sm"
        footer={<><Button variant="outline" onClick={() => setPendingDeleteAsset(null)}>إلغاء</Button><Button variant="danger" onClick={() => { if (pendingDeleteAsset) deleteAsset(pendingDeleteAsset.id); setPendingDeleteAsset(null); }}>حذف</Button></>}>
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm">{pendingDeleteAsset?.name}</p>
      </Modal>
      <Modal open={Boolean(pendingDeleteGam)} onClose={() => setPendingDeleteGam(null)} title="حذف الجمعية" description="سيتم حذف الجمعية وحركاتها المرتبطة." size="sm"
        footer={<><Button variant="outline" onClick={() => setPendingDeleteGam(null)}>إلغاء</Button><Button variant="danger" onClick={() => { if (pendingDeleteGam) deleteGam3eya(pendingDeleteGam.id); setPendingDeleteGam(null); }}>حذف</Button></>}>
        <p className="rounded-xl border border-background-200 bg-background-100 p-3 text-sm">{pendingDeleteGam?.name}</p>
      </Modal>
    </>
  );
}
