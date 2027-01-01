import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFinance } from "@/context/FinanceContext";
import { PageHeader, StatCard } from "@/components/ui/StatCard";
import Card, { CardHeader } from "@/components/ui/Card";
import MonthNav from "@/components/ui/MonthNav";
import Button from "@/components/ui/Button";
import SankeyFlow from "./components/SankeyFlow";
import WrappedModal from "./components/WrappedModal";
import { WEEKDAY_SHORT } from "@/data/defaults";
import { currentMonthKey, formatMoney, formatNumber, monthLabel, validMonth } from "@/lib/format";
import { localDay } from "@/lib/ledger";
import {
  compute90DayForecast,
  computeFinancialCalendar,
  computeMonthlyWrapped,
  computeSankeyFlow,
  getCycleRange,
} from "@/lib/insights";

export default function CashflowPage() {
  const { data, balances, updatePreferences } = useFinance();
  const [params, setParams] = useSearchParams();
  const selected = params.get("month") || "";
  const month = validMonth(selected) ? selected : currentMonthKey();
  const setMonth = (m: string) => setParams(m === currentMonthKey() ? {} : { month: m }, { replace: true });

  const [whatIf, setWhatIf] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [wrappedOpen, setWrappedOpen] = useState(false);

  const cycleStartDay = data.settings.cycleStartDay || 1;
  const cycle = useMemo(() => getCycleRange(month, cycleStartDay), [month, cycleStartDay]);
  const sankey = useMemo(() => computeSankeyFlow(data, month), [data, month]);
  const calendar = useMemo(() => computeFinancialCalendar(data, month), [data, month]);
  const forecast = useMemo(() => compute90DayForecast(data, balances, whatIf), [data, balances, whatIf]);
  const wrapped = useMemo(() => computeMonthlyWrapped(data, month), [data, month]);

  const safetyBuffer = Math.max(0, data.settings.safetyBuffer || 0);
  const todayYmd = localDay();
  const activeCell = calendar.cells.find((c) => c.ymd === selectedDay) ?? null;

  const forecastSeries = useMemo(
    () => forecast.points.filter((_, idx) => idx % 3 === 0 || idx === 90),
    [forecast.points],
  );

  return (
    <>
      <PageHeader
        title="التدفق النقدي والتوقعات"
        subtitle={cycle.isCustom ? `دورة مخصّصة: ${cycle.label}` : `تحليل مسار أموالك وتوقع السيولة لـ ٩٠ يوماً قادمة.`}
        actions={
          <>
            <div className="section-tabs flex rounded-xl p-1">
              <button
                type="button"
                aria-pressed={cycleStartDay === 1}
                onClick={() => updatePreferences({ cycleStartDay: 1 })}
                className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium"
              >
                شهري
              </button>
              <button
                type="button"
                aria-pressed={cycleStartDay !== 1}
                onClick={() => updatePreferences({ cycleStartDay: cycleStartDay === 1 ? 25 : cycleStartDay })}
                className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium"
              >
                دورة الراتب {cycleStartDay !== 1 ? `(${cycleStartDay})` : ""}
              </button>
            </div>
            <MonthNav month={month} onChange={setMonth} />
            <Button variant="outline" icon="ri-sparkling-2-line" onClick={() => setWrappedOpen(true)}>
              ملخص شهرك
            </Button>
          </>
        }
      />

      <section className="section-stats mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إجمالي الداخل" value={formatMoney(sankey.totalIn)} tone="income" icon="ri-arrow-left-down-line" />
        <StatCard label="إجمالي الخارج والادخار" value={formatMoney(sankey.totalOut)} tone="expense" icon="ri-arrow-right-up-line" />
        <StatCard
          label="الرصيد المتوقع بعد ٩٠ يوم"
          value={formatMoney(forecast.endingBalance)}
          tone={forecast.endingBalance >= safetyBuffer ? "primary" : "expense"}
          icon="ri-funds-line"
        />
        <StatCard
          label="أدنى نقطة سيولة متوقعة"
          value={formatMoney(forecast.minPoint.projected)}
          tone={forecast.minPoint.projected >= safetyBuffer ? "accent" : "expense"}
          icon="ri-shield-check-line"
        />
      </section>

      {/* Sankey Hero */}
      <Card className="mb-4">
        <CardHeader
          title="مخطط تدفق الدخل والمصاريف (Sankey)"
          subtitle={cycle.isCustom ? `الفترة: ${cycle.label}` : `مسار كل جنيه خلال ${monthLabel(month)}`}
          icon="ri-flow-chart"
          action={
            <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold tabular-nums text-primary-700">
              {formatMoney(sankey.totalIn)} داخل
            </span>
          }
        />
        <SankeyFlow flow={sankey} />
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Financial Calendar Heatmap */}
        <Card className="xl:col-span-2">
          <CardHeader
            title={`التقويم المالي — ${monthLabel(month)}`}
            subtitle="اضغط على أي يوم لمراجعة معاملاته واستحقاقاته"
            icon="ri-calendar-2-line"
            action={
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-foreground-500">
                <span className="inline-flex items-center gap-1"><i className="cal-dot bg-[#129a73]" />دخل</span>
                <span className="inline-flex items-center gap-1"><i className="cal-dot bg-[#d95b43]" />مصروف</span>
                <span className="inline-flex items-center gap-1"><i className="cal-dot bg-[#c9983a]" />قسط / جمعية</span>
                <span className="inline-flex items-center gap-1"><i className="cal-dot bg-[#5d69d6]" />اشتراك</span>
              </div>
            }
          />
          <div className="cal-grid mb-1.5 text-center text-[11px] font-semibold text-foreground-500">
            {WEEKDAY_SHORT.map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="cal-grid">
            {Array.from({ length: calendar.firstWeekday }).map((_, i) => <div key={`empty-${i}`} />)}
            {calendar.cells.map((cell) => (
              <button
                key={cell.ymd}
                type="button"
                aria-pressed={selectedDay === cell.ymd}
                onClick={() => setSelectedDay(selectedDay === cell.ymd ? null : cell.ymd)}
                className={`cal-day cursor-pointer lvl-${cell.level} ${cell.ymd === todayYmd ? "is-today" : ""}`}
              >
                <span className="tabular-nums">{cell.day}</span>
                <div className="cal-dots">
                  {cell.inflow > 0 && <span className="cal-dot bg-[#129a73]" title={`دخل ${formatMoney(cell.inflow)}`} />}
                  {cell.outflow > 0 && <span className="cal-dot bg-[#d95b43]" title={`مصروف ${formatMoney(cell.outflow)}`} />}
                  {cell.dues.some((d) => d.kind === "installment" || d.kind === "gam3eya") && (
                    <span className="cal-dot bg-[#c9983a]" title="قسط أو جمعية مستحقة" />
                  )}
                  {cell.dues.some((d) => d.kind === "recurring") && (
                    <span className="cal-dot bg-[#5d69d6]" title="اشتراك متكرر" />
                  )}
                </div>
                {cell.outflow > 0 && (
                  <span className="hidden text-[10px] font-semibold tabular-nums text-foreground-700 sm:block">
                    {formatMoney(cell.outflow, { compact: true, currency: false })}
                  </span>
                )}
              </button>
            ))}
          </div>

          {activeCell && (
            <div className="mt-4 rounded-2xl border border-background-200 bg-background-100 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <strong className="text-sm">يوم {activeCell.day} · {monthLabel(month)}</strong>
                <div className="flex gap-3 text-xs tabular-nums">
                  {activeCell.inflow > 0 && <span className="text-income">+{formatMoney(activeCell.inflow)}</span>}
                  {activeCell.outflow > 0 && <span className="text-expense">−{formatMoney(activeCell.outflow)}</span>}
                </div>
              </div>
              {activeCell.dues.length > 0 && (
                <div className="mb-2 space-y-1.5">
                  {activeCell.dues.map((d, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded-xl bg-background-50 px-3 py-2 text-xs">
                      <span><i className="ri-alarm-line me-1.5 text-warning" aria-hidden="true" />{d.title}</span>
                      <strong className="tabular-nums">{formatMoney(d.amount)}</strong>
                    </div>
                  ))}
                </div>
              )}
              {activeCell.transactions.length > 0 ? (
                <div className="space-y-1.5">
                  {activeCell.transactions.map((tx) => (
                    <Link
                      key={tx.id}
                      to={`/transactions?tx=${encodeURIComponent(tx.id)}`}
                      className="flex items-center justify-between rounded-xl bg-background-50 px-3 py-2 text-xs hover:border-primary-400"
                    >
                      <span className="truncate">{tx.title}</span>
                      <strong className={`tabular-nums ${tx.kind === "income" ? "text-income" : "text-expense"}`}>
                        {tx.kind === "income" ? "+" : "−"}{formatMoney(tx.amount)}
                      </strong>
                    </Link>
                  ))}
                </div>
              ) : activeCell.dues.length === 0 ? (
                <p className="text-xs text-foreground-500">لا توجد حركات أو استحقاقات في هذا اليوم.</p>
              ) : null}
            </div>
          )}
        </Card>

        {/* Right Stack: 90-Day Projection + What-If Simulator */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader
              title="توقعات الرصيد — ٩٠ يوماً"
              subtitle={`معدل الصرف المتغير التقديري: ${formatMoney(Math.round(forecast.avgDailyVariable))}/يوم`}
              icon="ri-line-chart-line"
            />
            <div className="h-[210px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecastSeries} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0e7c66" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#0e7c66" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 4" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted)" }} tickLine={false} axisLine={false} interval={5} />
                  <YAxis
                    tick={{ fontSize: 10, fill: "var(--muted)" }}
                    tickLine={false}
                    axisLine={false}
                    width={46}
                    tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${formatNumber(v / 1000, 0)}k` : String(v))}
                  />
                  <Tooltip
                    formatter={(value) => [formatMoney(Number(value)), "الرصيد المتوقع"]}
                    labelFormatter={(label) => `تاريخ ${label}`}
                    contentStyle={{ borderRadius: 12, borderColor: "var(--line)", background: "var(--paper)", fontSize: 12 }}
                  />
                  <ReferenceLine y={safetyBuffer} stroke="#d95b43" strokeDasharray="5 4" />
                  <Area type="monotone" dataKey="projected" stroke="#0e7c66" strokeWidth={2.6} fill="url(#forecastGrad)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {forecast.belowSafetyDay ? (
              <p className="mt-2 rounded-xl bg-expense-soft px-3 py-2 text-xs text-expense">
                <i className="ri-alert-line me-1 align-middle" aria-hidden="true" />
                تنبيه سيولة: قد ينخفض رصيدك عن حد الأمان يوم <strong>{forecast.belowSafetyDay.label}</strong> ({formatMoney(forecast.belowSafetyDay.projected)}).
              </p>
            ) : (
              <p className="mt-2 rounded-xl bg-income-soft px-3 py-2 text-xs text-income">
                <i className="ri-shield-check-line me-1 align-middle" aria-hidden="true" />
                وضعك مستقر خلال الـ ٩٠ يوماً القادمة فوق حد الأمان ({formatMoney(safetyBuffer)}).
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="محاكاة قرار مالي (What-If)"
              subtitle="جرّب شراءً كبيراً أو دخلاً إضافياً قبل تنفيذه"
              icon="ri-equalizer-line"
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-foreground-500">تأثير القرار</span>
              <span className={`rounded-full px-2.5 py-1 font-bold tabular-nums ${whatIf < 0 ? "bg-expense-soft text-expense" : whatIf > 0 ? "bg-income-soft text-income" : "bg-background-100 text-foreground-700"}`}>
                {whatIf > 0 ? "+" : ""}{formatMoney(whatIf)}
              </span>
            </div>
            <input
              type="range"
              min={-50000}
              max={50000}
              step={1000}
              value={whatIf}
              onChange={(e) => setWhatIf(Number(e.target.value))}
              aria-label="محاكاة مبلغ القرار المالي"
              className="mt-4 w-full accent-primary-600"
            />
            <div className="mt-1 flex justify-between text-[10px] tabular-nums text-foreground-400">
              <span>−50,000</span>
              <button type="button" onClick={() => setWhatIf(0)} className="text-primary-700 hover:underline">إعادة تعيين</button>
              <span>+50,000</span>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl border border-background-200 bg-background-100 px-3 py-2.5 text-xs">
              <span className="text-foreground-600">الرصيد المتوقع بعد القرار</span>
              <strong className={`tabular-nums ${forecast.endingBalance >= safetyBuffer ? "text-income" : "text-expense"}`}>
                {formatMoney(forecast.endingBalance)}
              </strong>
            </div>
          </Card>
        </div>
      </div>

      <WrappedModal
        open={wrappedOpen}
        onClose={() => setWrappedOpen(false)}
        wrapped={wrapped}
        privacyMode={data.settings.privacyMode}
      />
    </>
  );
}
