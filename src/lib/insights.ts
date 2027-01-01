import { addMonths, currentMonthKey, daysInMonth, formatMoney, formatNumber, monthLabel, monthLabelShort, pad2 } from "@/lib/format";
import { advanceDateYmd, localDay } from "@/lib/ledger";
import {
  computeNetWorth,
  debtRemaining,
  isExpenseLike,
  monthStats,
} from "@/lib/selectors";
import { calculate, digits, suggestCategory } from "@/lib/transactionTools";
import type {
  Account,
  AssetHolding,
  Category,
  DisplayUnit,
  FinanceData,
  Gam3eya,
  Installment,
  Transaction,
} from "@/types";

/* ---------------- Payday Cycle Engine ---------------- */

export interface CycleRange {
  startYmd: string;
  endYmd: string;
  daysTotal: number;
  daysElapsed: number;
  daysRemaining: number;
  label: string;
  isCustom: boolean;
}

function clampDay(year: number, monthIndex0: number, day: number) {
  const last = new Date(year, monthIndex0 + 1, 0).getDate();
  return Math.min(day, last);
}

function diffDays(fromYmd: string, toYmd: string): number {
  const [y1, m1, d1] = fromYmd.split("-").map(Number);
  const [y2, m2, d2] = toYmd.split("-").map(Number);
  const t1 = new Date(y1, m1 - 1, d1).getTime();
  const t2 = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((t2 - t1) / 86400000);
}

function addDaysYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + delta));
}

export function getCycleRange(anchorMonth: string, cycleStartDay = 1): CycleRange {
  const startDay = Math.min(28, Math.max(1, Math.round(cycleStartDay || 1)));
  const [year, month] = anchorMonth.split("-").map(Number);
  if (startDay === 1) {
    const dim = daysInMonth(anchorMonth);
    const startYmd = `${anchorMonth}-01`;
    const endYmd = `${anchorMonth}-${pad2(dim)}`;
    const today = localDay();
    const daysElapsed =
      today < startYmd ? 0 : today > endYmd ? dim : diffDays(startYmd, today) + 1;
    const daysRemaining = Math.max(1, dim - daysElapsed + (today >= startYmd && today <= endYmd ? 1 : 0));
    return {
      startYmd,
      endYmd,
      daysTotal: dim,
      daysElapsed,
      daysRemaining: today > endYmd ? 0 : daysRemaining,
      label: monthLabel(anchorMonth),
      isCustom: false,
    };
  }
  const prevMonth = addMonths(anchorMonth, -1);
  const [py, pm] = prevMonth.split("-").map(Number);
  const startYmd = localDay(new Date(py, pm - 1, clampDay(py, pm - 1, startDay)));
  const nextStart = localDay(new Date(year, month - 1, clampDay(year, month - 1, startDay)));
  const endYmd = addDaysYmd(nextStart, -1);
  const daysTotal = diffDays(startYmd, endYmd) + 1;
  const today = localDay();
  const daysElapsed =
    today < startYmd ? 0 : today > endYmd ? daysTotal : diffDays(startYmd, today) + 1;
  const daysRemaining = today > endYmd ? 0 : Math.max(1, daysTotal - daysElapsed + 1);
  return {
    startYmd,
    endYmd,
    daysTotal,
    daysElapsed,
    daysRemaining,
    label: `${Number(startYmd.slice(-2))} ${monthLabelShort(prevMonth).split(" ")[0]} ← ${Number(endYmd.slice(-2))} ${monthLabelShort(anchorMonth).split(" ")[0]}`,
    isCustom: true,
  };
}

export function cycleTransactions(transactions: Transaction[], startYmd: string, endYmd: string): Transaction[] {
  return transactions.filter((tx) => {
    const day = localDay(new Date(tx.date));
    return day >= startYmd && day <= endYmd;
  });
}

export function cycleStats(transactions: Transaction[], anchorMonth: string, cycleStartDay = 1) {
  const cycle = getCycleRange(anchorMonth, cycleStartDay);
  if (!cycle.isCustom) {
    return { ...monthStats(transactions, anchorMonth), cycle, list: cycleTransactions(transactions, cycle.startYmd, cycle.endYmd) };
  }
  const list = cycleTransactions(transactions, cycle.startYmd, cycle.endYmd);
  const byDay = new Array(cycle.daysTotal).fill(0) as number[];
  const byCategory: Record<string, number> = {};
  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let largestExpense: Transaction | null = null;
  for (const tx of list) {
    if (tx.kind === "income") {
      income += tx.amount;
      incomeCount++;
    }
    if (isExpenseLike(tx)) {
      expense += tx.amount;
      expenseCount++;
      if (tx.kind === "expense" && tx.splits) {
        for (const p of tx.splits) byCategory[p.categoryId] = (byCategory[p.categoryId] || 0) + p.amount;
      } else {
        const key = tx.kind === "debt_out" ? "__debt_payment__" : tx.categoryId || "other";
        byCategory[key] = (byCategory[key] || 0) + tx.amount;
      }
      const idx = diffDays(cycle.startYmd, localDay(new Date(tx.date)));
      if (byDay[idx] !== undefined) byDay[idx] += tx.amount;
      if (!largestExpense || tx.amount > largestExpense.amount) largestExpense = tx;
    }
  }
  return { income, expense, net: income - expense, count: list.length, byCategory, byDay, expenseCount, incomeCount, largestExpense, cycle, list };
}

/* ---------------- Gam3eya Helpers ---------------- */

export function gam3eyaSchedule(g: Gam3eya): { month: string; turn: number; isMyTurn: boolean; isPaid: boolean }[] {
  return Array.from({ length: g.totalMembers }, (_, i) => {
    const month = addMonths(g.startMonth, i);
    const turn = i + 1;
    return {
      month,
      turn,
      isMyTurn: turn === g.myTurn,
      isPaid: g.paidMonths.includes(month),
    };
  });
}

export function gam3eyaNextUnpaidMonth(g: Gam3eya): string | null {
  const next = gam3eyaSchedule(g).find((s) => !s.isPaid);
  return next ? next.month : null;
}

export function gam3eyaTotalPool(g: Gam3eya): number {
  return g.monthlyShare * g.totalMembers;
}

export function gam3eyaPayoutMonth(g: Gam3eya): string {
  return addMonths(g.startMonth, g.myTurn - 1);
}

/* ---------------- Upcoming Obligations Rail ---------------- */

export interface UpcomingObligation {
  id: string;
  title: string;
  amount: number;
  kind: "recurring_expense" | "recurring_income" | "installment" | "debt_borrowed" | "debt_lent" | "gam3eya";
  dueDate: string;
  daysLeft: number;
  urgency: "overdue" | "today" | "soon" | "upcoming";
  route: string;
  icon: string;
  color: string;
}

export function computeUpcomingObligations(data: FinanceData, horizonDays = 14): UpcomingObligation[] {
  const today = localDay();
  const items: UpcomingObligation[] = [];

  const push = (entry: Omit<UpcomingObligation, "daysLeft" | "urgency">) => {
    const daysLeft = diffDays(today, entry.dueDate);
    if (daysLeft > horizonDays) return;
    const urgency =
      daysLeft < 0 ? "overdue" : daysLeft === 0 ? "today" : daysLeft <= 4 ? "soon" : "upcoming";
    items.push({ ...entry, daysLeft, urgency });
  };

  for (const r of data.recurring) {
    if (!r.active) continue;
    push({
      id: `rec-${r.id}`,
      title: r.title,
      amount: r.amount,
      kind: r.kind === "income" ? "recurring_income" : "recurring_expense",
      dueDate: r.nextDueDate,
      route: "/recurring",
      icon: r.kind === "income" ? "ri-arrow-left-down-line" : "ri-repeat-2-line",
      color: r.kind === "income" ? "#129A73" : "#3AA6A0",
    });
  }

  for (const inst of data.installments) {
    if (inst.paidCount >= inst.totalCount) continue;
    push({
      id: `inst-${inst.id}`,
      title: `${inst.title} (${inst.paidCount + 1}/${inst.totalCount})`,
      amount: inst.installmentAmount,
      kind: "installment",
      dueDate: inst.nextDueDate,
      route: "/wealth",
      icon: "ri-bank-card-2-line",
      color: "#C48B2C",
    });
  }

  for (const debt of data.debts) {
    const rem = debtRemaining(debt);
    if (!rem || !debt.dueDate) continue;
    push({
      id: `debt-${debt.id}`,
      title: debt.direction === "borrowed" ? `سداد لـ ${debt.person}` : `تحصيل من ${debt.person}`,
      amount: rem,
      kind: debt.direction === "borrowed" ? "debt_borrowed" : "debt_lent",
      dueDate: debt.dueDate.slice(0, 10),
      route: "/debts",
      icon: debt.direction === "borrowed" ? "ri-arrow-right-up-line" : "ri-hand-coin-line",
      color: debt.direction === "borrowed" ? "#C94F5A" : "#2F7E6A",
    });
  }

  for (const g of data.gam3eyas) {
    const nextMonth = gam3eyaNextUnpaidMonth(g);
    if (!nextMonth) continue;
    push({
      id: `gam-${g.id}`,
      title: `جمعية ${g.name}`,
      amount: g.monthlyShare,
      kind: "gam3eya",
      dueDate: `${nextMonth}-01`,
      route: "/wealth?tab=gam3eya",
      icon: "ri-donut-chart-line",
      color: "#D4A853",
    });
  }

  return items.sort((a, b) => a.daysLeft - b.daysLeft || b.amount - a.amount);
}

/* ---------------- Safe-to-Spend Daily Allowance ---------------- */

export interface SafeToSpendResult {
  liquidBalance: number;
  upcomingDue: number;
  savingsReserve: number;
  safetyBuffer: number;
  daysRemaining: number;
  totalSafe: number;
  dailySafe: number;
  cycle: CycleRange;
}

export function computeSafeToSpend(
  data: FinanceData,
  balances: Record<string, number>,
  anchorMonth = currentMonthKey(),
): SafeToSpendResult {
  const cycle = getCycleRange(anchorMonth, data.settings.cycleStartDay || 1);
  const liquidBalance = Object.values(balances).reduce((s, v) => s + v, 0);
  const today = localDay();
  const windowEnd = cycle.endYmd > today ? cycle.endYmd : today;
  const horizon = Math.max(0, diffDays(today, windowEnd));

  const upcomingDue = computeUpcomingObligations(data, horizon)
    .filter((o) =>
      o.kind === "recurring_expense" ||
      o.kind === "installment" ||
      o.kind === "debt_borrowed" ||
      o.kind === "gam3eya",
    )
    .reduce((s, o) => s + o.amount, 0);

  const cycleTx = cycleTransactions(data.transactions, cycle.startYmd, cycle.endYmd);
  const cycleIncome = cycleTx.reduce((s, t) => (t.kind === "income" ? s + t.amount : s), 0);
  const targetPct = data.settings.savingsTargetPct ?? 15;
  const savingsReserve = cycleIncome > 0 ? Math.round((cycleIncome * targetPct) / 100) : 0;
  const safetyBuffer = Math.max(0, data.settings.safetyBuffer || 0);

  const budgetTotal = data.budgets[anchorMonth]?.total;
  let totalSafe: number;
  if (budgetTotal && budgetTotal > 0) {
    const spent = cycleTx.reduce((s, t) => (isExpenseLike(t) ? s + t.amount : s), 0);
    totalSafe = Math.min(liquidBalance - upcomingDue - safetyBuffer, budgetTotal - spent);
  } else {
    totalSafe = liquidBalance - upcomingDue - savingsReserve - safetyBuffer;
  }

  const daysRemaining = Math.max(1, cycle.daysRemaining || 1);
  const dailySafe = totalSafe / daysRemaining;
  return {
    liquidBalance,
    upcomingDue,
    savingsReserve,
    safetyBuffer,
    daysRemaining,
    totalSafe,
    dailySafe,
    cycle,
  };
}

/* ---------------- 90-Day Balance Projection & What-If ---------------- */

export interface ForecastPoint {
  dayOffset: number;
  date: string;
  label: string;
  projected: number;
  low: number;
  high: number;
  events: string[];
}

export interface ForecastSummary {
  points: ForecastPoint[];
  minPoint: ForecastPoint;
  endingBalance: number;
  avgDailyVariable: number;
  belowSafetyDay: ForecastPoint | null;
}

export function compute90DayForecast(
  data: FinanceData,
  balances: Record<string, number>,
  whatIfDelta = 0,
): ForecastSummary {
  const today = localDay();
  const endHorizon = addDaysYmd(today, 90);
  const startBalance = Object.values(balances).reduce((s, v) => s + v, 0) + whatIfDelta;
  const safetyBuffer = Math.max(0, data.settings.safetyBuffer || 0);

  // Estimate baseline daily variable expense from last 60 days excluding scheduled items
  const sixtyAgo = addDaysYmd(today, -60);
  const refIds = new Set([...data.recurring.map((r) => r.id), ...data.installments.map((i) => i.id)]);
  const variableTxs = data.transactions.filter((tx) => {
    const d = localDay(new Date(tx.date));
    return isExpenseLike(tx) && d >= sixtyAgo && d <= today && !(tx.refId && refIds.has(tx.refId));
  });
  const totalVar = variableTxs.reduce((s, tx) => s + tx.amount, 0);
  const avgDailyVariable = totalVar / 60;

  // Map scheduled events across next 90 days
  const eventMap = new Map<string, { delta: number; label: string }[]>();
  const addEvent = (ymd: string, delta: number, label: string) => {
    if (ymd < today || ymd > endHorizon) return;
    const list = eventMap.get(ymd) ?? [];
    list.push({ delta, label });
    eventMap.set(ymd, list);
  };

  for (const r of data.recurring) {
    if (!r.active) continue;
    let cursor = r.nextDueDate < today ? today : r.nextDueDate;
    const anchor = r.anchorDay ?? Number(r.nextDueDate.slice(-2));
    let guard = 0;
    while (cursor <= endHorizon && guard < 20) {
      addEvent(cursor, r.kind === "income" ? r.amount : -r.amount, r.title);
      cursor = advanceDateYmd(cursor, r.cadence, anchor);
      guard++;
    }
  }

  for (const inst of data.installments) {
    let left = inst.totalCount - inst.paidCount;
    let cursor = inst.nextDueDate < today ? today : inst.nextDueDate;
    const anchor = inst.anchorDay ?? Number(inst.nextDueDate.slice(-2));
    while (left > 0 && cursor <= endHorizon) {
      addEvent(cursor, -inst.installmentAmount, `قسط ${inst.title}`);
      cursor = advanceDateYmd(cursor, "monthly", anchor);
      left--;
    }
  }

  for (const d of data.debts) {
    const rem = debtRemaining(d);
    if (!rem || !d.dueDate) continue;
    const due = d.dueDate.slice(0, 10);
    if (due >= today && due <= endHorizon) {
      addEvent(due, d.direction === "lent" ? rem : -rem, d.direction === "lent" ? `تحصيل من ${d.person}` : `سداد لـ ${d.person}`);
    }
  }

  for (const g of data.gam3eyas) {
    for (const s of gam3eyaSchedule(g)) {
      const payDay = `${s.month}-01`;
      if (!s.isPaid && payDay >= today && payDay <= endHorizon) {
        addEvent(payDay, -g.monthlyShare, `جمعية ${g.name}`);
      }
      if (s.isMyTurn && !g.received && payDay >= today && payDay <= endHorizon) {
        addEvent(payDay, gam3eyaTotalPool(g), `قبض جمعية ${g.name}`);
      }
    }
  }

  const points: ForecastPoint[] = [];
  let running = startBalance;
  for (let i = 0; i <= 90; i++) {
    const ymd = addDaysYmd(today, i);
    const evs = eventMap.get(ymd) ?? [];
    for (const e of evs) running += e.delta;
    if (i > 0) running -= avgDailyVariable;
    const spread = Math.sqrt(i) * avgDailyVariable * 0.65;
    points.push({
      dayOffset: i,
      date: ymd,
      label: `${Number(ymd.slice(8, 10))}/${Number(ymd.slice(5, 7))}`,
      projected: Math.round(running),
      low: Math.round(running - spread),
      high: Math.round(running + spread),
      events: evs.map((e) => e.label),
    });
  }

  const minPoint = points.reduce((min, p) => (p.projected < min.projected ? p : min), points[0]);
  const belowSafetyDay = points.find((p) => p.projected < safetyBuffer) ?? null;

  return {
    points,
    minPoint,
    endingBalance: points[points.length - 1].projected,
    avgDailyVariable,
    belowSafetyDay,
  };
}

/* ---------------- Sankey Cash Flow Builder ---------------- */

export interface SankeyBucket {
  id: string;
  label: string;
  amount: number;
  color: string;
}

export interface SankeyData {
  sources: SankeyBucket[];
  targets: SankeyBucket[];
  totalIn: number;
  totalOut: number;
}

const ESSENTIALS_IDS = new Set(["food", "transport", "home", "internet", "health", "education", "university"]);

export function computeSankeyFlow(data: FinanceData, anchorMonth: string): SankeyData {
  const cycle = getCycleRange(anchorMonth, data.settings.cycleStartDay || 1);
  const txs = cycleTransactions(data.transactions, cycle.startYmd, cycle.endYmd);
  const installmentIds = new Set(data.installments.map((i) => i.id));
  const gamIds = new Set(data.gam3eyas.map((g) => g.id));

  const sourceMap = new Map<string, number>();
  let totalIn = 0;
  let essentials = 0;
  let installments = 0;
  let wants = 0;
  let savings = 0;
  let debtsOut = 0;

  for (const tx of txs) {
    if (tx.kind === "income") {
      totalIn += tx.amount;
      const key = tx.title.trim() || "دخل آخر";
      sourceMap.set(key, (sourceMap.get(key) || 0) + tx.amount);
    } else if (tx.kind === "save") {
      savings += tx.amount;
    } else if (tx.kind === "debt_out") {
      debtsOut += tx.amount;
    } else if (tx.kind === "expense") {
      if (tx.refId && installmentIds.has(tx.refId)) {
        installments += tx.amount;
      } else if (tx.refId && gamIds.has(tx.refId)) {
        savings += tx.amount;
      } else if (tx.splits?.length) {
        for (const p of tx.splits) {
          if (ESSENTIALS_IDS.has(p.categoryId)) essentials += p.amount;
          else wants += p.amount;
        }
      } else if (tx.categoryId && ESSENTIALS_IDS.has(tx.categoryId)) {
        essentials += tx.amount;
      } else {
        wants += tx.amount;
      }
    }
  }

  const rawSources = Array.from(sourceMap.entries())
    .sort((a, b) => b[1] - a[1]);
  const topSources = rawSources.slice(0, 3).map(([label, amount], idx) => ({
    id: `src-${idx}`,
    label,
    amount: Math.round(amount),
    color: ["#0E7C66", "#2BA88F", "#5D69D6"][idx] || "#0E7C66",
  }));
  const otherSrc = rawSources.slice(3).reduce((s, [, a]) => s + a, 0);
  if (otherSrc > 0) {
    topSources.push({ id: "src-other", label: "مصادر أخرى", amount: Math.round(otherSrc), color: "#648C94" });
  }

  const totalSpent = essentials + installments + wants + debtsOut;
  const leftover = Math.max(0, totalIn - totalSpent - savings);
  const targets: SankeyBucket[] = [
    { id: "essentials", label: "أساسيات", amount: Math.round(essentials), color: "#0E7C66" },
    { id: "installments", label: "أقساط والتزامات", amount: Math.round(installments), color: "#D95B43" },
    { id: "wants", label: "تسوق وترفيه", amount: Math.round(wants), color: "#C9983A" },
    { id: "debts", label: "سداد ديون", amount: Math.round(debtsOut), color: "#B84B59" },
    { id: "savings", label: "ادخار وجمعيات", amount: Math.round(savings + leftover), color: "#5D69D6" },
  ].filter((t) => t.amount > 0);

  return {
    sources: topSources,
    targets,
    totalIn: Math.round(totalIn),
    totalOut: Math.round(totalSpent + savings),
  };
}

/* ---------------- Financial Calendar Heatmap ---------------- */

export interface CalendarDayCell {
  ymd: string;
  day: number;
  inflow: number;
  outflow: number;
  level: 0 | 1 | 2 | 3 | 4;
  transactions: Transaction[];
  dues: { title: string; amount: number; kind: "recurring" | "installment" | "debt" | "gam3eya" }[];
}

export function computeFinancialCalendar(data: FinanceData, month: string): {
  firstWeekday: number; // 0=Sun..6=Sat
  cells: CalendarDayCell[];
} {
  const dim = daysInMonth(month);
  const [y, m] = month.split("-").map(Number);
  const firstWeekday = new Date(y, m - 1, 1).getDay();

  const map = new Map<string, CalendarDayCell>();
  for (let d = 1; d <= dim; d++) {
    const ymd = `${month}-${pad2(d)}`;
    map.set(ymd, { ymd, day: d, inflow: 0, outflow: 0, level: 0, transactions: [], dues: [] });
  }

  for (const tx of data.transactions) {
    const ymd = localDay(new Date(tx.date));
    const cell = map.get(ymd);
    if (!cell) continue;
    cell.transactions.push(tx);
    if (tx.kind === "income") cell.inflow += tx.amount;
    if (isExpenseLike(tx)) cell.outflow += tx.amount;
  }

  for (const r of data.recurring) {
    if (!r.active) continue;
    const cell = map.get(r.nextDueDate);
    if (cell) cell.dues.push({ title: r.title, amount: r.amount, kind: "recurring" });
  }
  for (const i of data.installments) {
    if (i.paidCount >= i.totalCount) continue;
    const cell = map.get(i.nextDueDate);
    if (cell) cell.dues.push({ title: i.title, amount: i.installmentAmount, kind: "installment" });
  }
  for (const d of data.debts) {
    if (!debtRemaining(d) || !d.dueDate) continue;
    const cell = map.get(d.dueDate.slice(0, 10));
    if (cell) cell.dues.push({ title: d.person, amount: debtRemaining(d), kind: "debt" });
  }
  for (const g of data.gam3eyas) {
    const next = gam3eyaNextUnpaidMonth(g);
    if (next === month) {
      const cell = map.get(`${month}-01`);
      if (cell) cell.dues.push({ title: `جمعية ${g.name}`, amount: g.monthlyShare, kind: "gam3eya" });
    }
  }

  const cells = Array.from(map.values());
  const maxOut = Math.max(0, ...cells.map((c) => c.outflow));
  if (maxOut > 0) {
    for (const c of cells) {
      const ratio = c.outflow / maxOut;
      c.level = c.outflow === 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.5 ? 2 : ratio < 0.8 ? 3 : 4;
    }
  }

  return { firstWeekday, cells };
}

/* ---------------- Duplicate Detection & Local Anomaly Engine ---------------- */

function normalizeSimple(text: string): string {
  return text.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ً-ْـ]/g, "").trim();
}

export function detectDuplicateIds(transactions: Transaction[]): Set<string> {
  const duplicates = new Set<string>();
  const expenses = transactions
    .filter((tx) => (tx.kind === "expense" || tx.kind === "income") && !tx.refId)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  for (let i = 0; i < expenses.length; i++) {
    for (let j = i + 1; j < expenses.length; j++) {
      const a = expenses[i];
      const b = expenses[j];
      const dt = Math.abs(Date.parse(b.date) - Date.parse(a.date));
      if (dt > 48 * 3600 * 1000) break;
      if (
        a.kind === b.kind &&
        a.accountId === b.accountId &&
        Math.abs(a.amount - b.amount) < 0.01 &&
        normalizeSimple(a.title) === normalizeSimple(b.title)
      ) {
        duplicates.add(a.id);
        duplicates.add(b.id);
      }
    }
  }
  return duplicates;
}

export interface LocalInsight {
  id: string;
  tone: "positive" | "warning" | "info";
  icon: string;
  title: string;
  detail: string;
  to?: string;
}

export function computeSavingsStreak(transactions: Transaction[]): number {
  const daySet = new Set(transactions.map((t) => localDay(new Date(t.date))));
  const today = localDay();
  let streak = 0;
  let cursor = daySet.has(today) ? today : addDaysYmd(today, -1);
  while (daySet.has(cursor) && streak < 365) {
    streak++;
    cursor = addDaysYmd(cursor, -1);
  }
  return streak;
}

export function computeLocalInsights(data: FinanceData, anchorMonth = currentMonthKey()): LocalInsight[] {
  const insights: LocalInsight[] = [];
  const stats = monthStats(data.transactions, anchorMonth);
  const prev = monthStats(data.transactions, addMonths(anchorMonth, -1));
  const budgetTotal = data.budgets[anchorMonth]?.total;
  const cycle = getCycleRange(anchorMonth, data.settings.cycleStartDay || 1);

  if (budgetTotal && budgetTotal > 0 && cycle.daysElapsed > 0 && cycle.daysElapsed < cycle.daysTotal) {
    const expectedRatio = cycle.daysElapsed / cycle.daysTotal;
    const actualRatio = stats.expense / budgetTotal;
    if (actualRatio > expectedRatio + 0.14) {
      const projected = Math.round((stats.expense / cycle.daysElapsed) * cycle.daysTotal);
      insights.push({
        id: "pace-warn",
        tone: "warning",
        icon: "ri-speed-up-line",
        title: "وتيرة الصرف أسرع من المعدل",
        detail: `على المعدل الحالي قد تصل إلى ${formatMoney(projected)} بنهاية الشهر مقابل ميزانية ${formatMoney(budgetTotal)}.`,
        to: `/budgets?month=${anchorMonth}`,
      });
    } else if (actualRatio < expectedRatio - 0.1 && stats.expense > 0) {
      insights.push({
        id: "pace-good",
        tone: "positive",
        icon: "ri-sparkling-2-line",
        title: "أداء ممتاز في ضبط الميزانية",
        detail: `معدل صرفك أقل من المسار المتوقع بنسبة ${Math.round((expectedRatio - actualRatio) * 100)}% حتى الآن.`,
        to: `/budgets?month=${anchorMonth}`,
      });
    }
  }

  const dups = detectDuplicateIds(data.transactions);
  if (dups.size > 0) {
    insights.push({
      id: "dup-alert",
      tone: "warning",
      icon: "ri-file-copy-2-line",
      title: `تم رصد ${dups.size} معاملات يُحتمل تكرارها`,
      detail: "نفس المبلغ والاسم والحساب خلال ٤٨ ساعة — راجعها في سجل المعاملات.",
      to: "/transactions",
    });
  }

  // Category spike vs last month
  let topSpike: { name: string; diff: number; pct: number } | null = null;
  for (const [catId, spent] of Object.entries(stats.byCategory)) {
    const prevSpent = prev.byCategory[catId] || 0;
    if (prevSpent >= 200 && spent > prevSpent * 1.35 && spent - prevSpent >= 300) {
      const pct = Math.round(((spent - prevSpent) / prevSpent) * 100);
      if (!topSpike || spent - prevSpent > topSpike.diff) {
        const name = data.categories.find((c) => c.id === catId)?.name || "تصنيف";
        topSpike = { name, diff: spent - prevSpent, pct };
      }
    }
  }
  if (topSpike) {
    insights.push({
      id: "cat-spike",
      tone: "info",
      icon: "ri-line-chart-line",
      title: `ارتفاع ملحوظ في «${topSpike.name}»`,
      detail: `زيادة ${topSpike.pct}% (+${formatMoney(topSpike.diff)}) مقارنة بالشهر السابق.`,
      to: `/reports?month=${anchorMonth}`,
    });
  }

  if (stats.income > 0 && stats.net > 0) {
    const saveRate = Math.round((stats.net / stats.income) * 100);
    if (saveRate >= (data.settings.savingsTargetPct ?? 15)) {
      insights.push({
        id: "save-win",
        tone: "positive",
        icon: "ri-award-line",
        title: `نسبة ادخار ${saveRate}% هذا الشهر`,
        detail: `تجاوزت هدفك (${data.settings.savingsTargetPct ?? 15}%) بصافي ${formatMoney(stats.net)}.`,
        to: `/cashflow?month=${anchorMonth}`,
      });
    }
  }

  const upcoming7 = computeUpcomingObligations(data, 7).filter(
    (o) => o.kind !== "recurring_income" && o.kind !== "debt_lent",
  );
  if (upcoming7.length >= 2) {
    const total7 = upcoming7.reduce((s, o) => s + o.amount, 0);
    insights.push({
      id: "heavy-week",
      tone: "info",
      icon: "ri-calendar-todo-line",
      title: `${upcoming7.length} التزامات خلال الأسبوع القادم`,
      detail: `إجمالي المستحق قريباً ${formatMoney(total7)} — تأكد من تغطية الحسابات.`,
      to: "/cashflow",
    });
  }

  return insights.slice(0, 3);
}

/* ---------------- Installment Payoff Timeline ---------------- */

export interface PayoffMonthRow {
  month: string;
  label: string;
  total: number;
  byPlan: Record<string, number>;
}

export function computeInstallmentPayoffTimeline(installments: Installment[]): {
  rows: PayoffMonthRow[];
  plans: { id: string; title: string; color: string }[];
  debtFreeMonth: string | null;
  monthlyFreedAtEnd: number;
} {
  const palette = ["#D95B43", "#C9983A", "#5D69D6", "#2BA88F", "#D0699B", "#3B82C4"];
  const active = installments.filter((i) => i.paidCount < i.totalCount);
  const plans = active.map((i, idx) => ({ id: i.id, title: i.title, color: palette[idx % palette.length] }));
  const baseMonth = currentMonthKey();
  const maxLeft = Math.min(18, Math.max(6, ...active.map((i) => i.totalCount - i.paidCount)));

  const rows: PayoffMonthRow[] = [];
  let debtFreeMonth: string | null = null;

  for (let offset = 0; offset < maxLeft; offset++) {
    const month = addMonths(baseMonth, offset);
    const byPlan: Record<string, number> = {};
    let total = 0;
    for (const inst of active) {
      const startMonth = inst.nextDueDate.slice(0, 7);
      const startOffset = Math.max(0, (Number(startMonth.slice(0, 4)) - Number(baseMonth.slice(0, 4))) * 12 + (Number(startMonth.slice(5, 7)) - Number(baseMonth.slice(5, 7))));
      const left = inst.totalCount - inst.paidCount;
      if (offset >= startOffset && offset < startOffset + left) {
        byPlan[inst.id] = inst.installmentAmount;
        total += inst.installmentAmount;
      }
    }
    if (total === 0 && !debtFreeMonth && active.length > 0) debtFreeMonth = month;
    rows.push({ month, label: monthLabelShort(month), total, byPlan });
  }

  return {
    rows,
    plans,
    debtFreeMonth: debtFreeMonth ?? (active.length ? addMonths(baseMonth, Math.max(...active.map((i) => i.totalCount - i.paidCount))) : null),
    monthlyFreedAtEnd: active.reduce((s, i) => s + i.installmentAmount, 0),
  };
}

/* ---------------- Net Worth 12-Month Trend ---------------- */

export function computeNetWorthSeries(data: FinanceData, count = 12): { month: string; label: string; value: number }[] {
  const currentNw = computeNetWorth(data);
  const current = currentMonthKey();
  const months = Array.from({ length: count }, (_, i) => addMonths(current, i - (count - 1)));
  // Walk backwards from today's exact netWorth by subtracting each month's net cash flow
  const values: number[] = new Array(count).fill(currentNw);
  for (let i = count - 1; i > 0; i--) {
    const stats = monthStats(data.transactions, months[i]);
    values[i - 1] = values[i] - stats.net;
  }
  return months.map((month, i) => ({
    month,
    label: monthLabelShort(month),
    value: Math.round(values[i]),
  }));
}

/* ---------------- Multi-Currency Display Helper ---------------- */

export function getDisplayUnitRate(assets: AssetHolding[], unit: DisplayUnit): { rate: number; hasRate: boolean; label: string } {
  if (unit === "EGP") return { rate: 1, hasRate: true, label: "ج.م" };
  if (unit === "USD") {
    const usd = assets.find((a) => a.kind === "usd" && a.currentPricePerUnit > 0);
    return { rate: usd ? usd.currentPricePerUnit : 50, hasRate: Boolean(usd), label: "$" };
  }
  const g21 = assets.find((a) => a.kind === "gold_21" && a.currentPricePerUnit > 0);
  const g24 = assets.find((a) => a.kind === "gold_24" && a.currentPricePerUnit > 0);
  const rate = g21 ? g21.currentPricePerUnit : g24 ? (g24.currentPricePerUnit * 21) / 24 : 3800;
  return { rate, hasRate: Boolean(g21 || g24), label: "جم 21" };
}

export function formatDisplayUnit(amountEgp: number, unit: DisplayUnit, assets: AssetHolding[]): string {
  if (unit === "EGP") return formatMoney(amountEgp);
  const { rate, label } = getDisplayUnitRate(assets, unit);
  const converted = amountEgp / Math.max(rate, 0.0001);
  if (unit === "USD") return `$${formatNumber(converted, converted >= 100 ? 0 : 2)}`;
  return `${formatNumber(converted, 2)} ${label}`;
}

/* ---------------- Monthly Financial Wrapped ---------------- */

export interface MonthlyWrappedData {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number;
  topCategory: { name: string; amount: number; color: string } | null;
  bestDay: { day: number; amount: number } | null;
  streak: number;
  txCount: number;
}

export function computeMonthlyWrapped(data: FinanceData, month: string): MonthlyWrappedData {
  const stats = monthStats(data.transactions, month);
  const savingsRate = stats.income > 0 ? Math.round((stats.net / stats.income) * 100) : 0;
  const topEntry = Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1])[0];
  const topCat = topEntry
    ? {
        name: data.categories.find((c) => c.id === topEntry[0])?.name || (topEntry[0] === "__debt_payment__" ? "سداد ديون" : "أخرى"),
        amount: topEntry[1],
        color: data.categories.find((c) => c.id === topEntry[0])?.color || "#D4A853",
      }
    : null;
  const nonZeroDays = stats.byDay
    .map((amount, idx) => ({ day: idx + 1, amount }))
    .filter((d) => d.amount > 0);
  const bestDay = nonZeroDays.length
    ? nonZeroDays.reduce((best, cur) => (cur.amount < best.amount ? cur : best))
    : null;
  return {
    month,
    label: monthLabel(month),
    income: stats.income,
    expense: stats.expense,
    net: stats.net,
    savingsRate,
    topCategory: topCat,
    bestDay,
    streak: computeSavingsStreak(data.transactions),
    txCount: stats.count,
  };
}

/* ---------------- Natural-Language Arabic Entry Parser ---------------- */

export interface ParsedEntry {
  kind: "expense" | "income" | "transfer";
  amount: number;
  title: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  dateYmd: string;
  dateLabel: string;
  source: "natural" | "sms";
  note?: string;
}

const ACCOUNT_HINTS: { type: Account["type"]; words: string[] }[] = [
  { type: "vodafone", words: ["فودافون", "فودافون كاش", "vf", "vodafone", "فودا"] },
  { type: "instapay", words: ["انستاباي", "انستا باي", "انستا", "instapay", "ipn"] },
  { type: "cash", words: ["كاش", "نقدي", "البيت", "جيبي"] },
  { type: "bank", words: ["بنك", "الاهلي", "مصر", "cib", "qnb", "hsbc", "الفيزا", "فيزا", "كريدت", "ماستر"] },
  { type: "wallet", words: ["محفظه", "اورانج", "اتصالات", "we", "وي باي"] },
];

function matchAccount(text: string, accounts: Account[]): Account | undefined {
  const norm = normalizeSimple(text);
  // First exact or substring match on user's actual account names
  for (const acc of accounts) {
    const anorm = normalizeSimple(acc.name);
    if (anorm.length >= 2 && norm.includes(anorm)) return acc;
  }
  for (const hint of ACCOUNT_HINTS) {
    if (hint.words.some((w) => norm.includes(normalizeSimple(w)))) {
      const found = accounts.find((a) => a.type === hint.type || normalizeSimple(a.name).includes(normalizeSimple(hint.words[0])));
      if (found) return found;
    }
  }
  return undefined;
}

function extractRelativeDate(text: string): { ymd: string; label: string; matched?: RegExpMatchArray } {
  const today = localDay();
  const norm = normalizeSimple(text);
  if (/اول امبارح|اول امس/.test(norm)) return { ymd: addDaysYmd(today, -2), label: "أول أمس" };
  if (/امبارح|امس|البارحه/.test(norm)) return { ymd: addDaysYmd(today, -1), label: "أمس" };
  if (/النهارده|اليوم/.test(norm)) return { ymd: today, label: "اليوم" };
  const dateMatch = digits(text).match(/(\d{4})-(\d{2})-(\d{2})/) || digits(text).match(/(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?/);
  if (dateMatch) {
    if (dateMatch[0].includes("-") && dateMatch[1].length === 4) {
      return { ymd: dateMatch[0], label: dateMatch[0], matched: dateMatch };
    }
    const d = Number(dateMatch[1]);
    const m = Number(dateMatch[2]);
    const y = dateMatch[3] ? (dateMatch[3].length === 2 ? 2000 + Number(dateMatch[3]) : Number(dateMatch[3])) : new Date().getFullYear();
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const ymd = `${y}-${pad2(m)}-${pad2(d)}`;
      return { ymd, label: ymd, matched: dateMatch };
    }
  }
  return { ymd: today, label: "اليوم" };
}

export function parseNaturalEntry(
  raw: string,
  accounts: Account[],
  categories: Category[],
  transactions: Transaction[],
): ParsedEntry | null {
  const text = digits(raw).trim();
  if (!text || !accounts.length) return null;

  // Support arithmetic expressions or plain numbers at start/anywhere
  const exprMatch = text.match(/\(([\d+\-*/.\s×÷]+)\)|(\d+(?:\.\d{1,2})?(?:\s*[+\-*/×÷]\s*\d+(?:\.\d{1,2})?)*)/);
  if (!exprMatch) return null;
  const amount = calculate(exprMatch[0]);
  if (!amount || amount <= 0) return null;

  const norm = normalizeSimple(text);
  const isTransfer = /(?:تحويل|حولت|نقلت)/.test(norm);
  const isIncome = !isTransfer && /(?:قبضت|راتب|مرتب|استلمت|جالي|دخل|مكافاه|فريلانس|ربح)/.test(norm);
  const kind: ParsedEntry["kind"] = isTransfer ? "transfer" : isIncome ? "income" : "expense";

  let account = matchAccount(text, accounts) ?? accounts[0];
  let toAccountId: string | undefined;
  if (isTransfer && accounts.length >= 2) {
    const parts = norm.split(/\s+(?:الي|ل|إلى)\s+/);
    if (parts.length >= 2) {
      const from = matchAccount(parts[0], accounts);
      const to = matchAccount(parts[1], accounts.filter((a) => a.id !== from?.id));
      if (from) account = from;
      if (to) toAccountId = to.id;
    }
    if (!toAccountId) toAccountId = accounts.find((a) => a.id !== account.id)?.id;
  }

  const dateInfo = extractRelativeDate(text);

  // Clean title from amount, currency words, dates, and standalone Arabic stop-words
  let title = text
    .replace(exprMatch[0], " ")
    .replace(/فودافون\s*كاش|انستا\s*باي|انستاباي|اول\s*امبارح|اول\s*امس/gi, " ")
    .replace(/(?:^|\s)(?:ج\.?م|جنيه|مصري|egp|le|l\.e|امبارح|امس|النهارده|اليوم|البارحه|من|الى|إلى|على|علي|في|عن|كاش|تحويل|حولت|دفعت|قبضت|استلمت|ب)(?=\s|$)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (dateInfo.matched) title = title.replace(dateInfo.matched[0], " ").trim();
  if (!title) {
    title = kind === "income" ? "دخل" : kind === "transfer" ? "تحويل بين الحسابات" : "مصروف";
  }

  const categoryId =
    kind === "expense"
      ? suggestCategory(title, categories, transactions) ?? categories[0]?.id
      : undefined;

  return {
    kind,
    amount,
    title,
    accountId: account.id,
    toAccountId,
    categoryId,
    dateYmd: dateInfo.ymd,
    dateLabel: dateInfo.label,
    source: "natural",
  };
}

/* ---------------- Egyptian SMS / InstaPay / Vodafone Cash Parser ---------------- */

export function parseEgyptianSms(
  raw: string,
  accounts: Account[],
  categories: Category[],
  transactions: Transaction[],
): ParsedEntry | null {
  const text = digits(raw).trim();
  if (text.length < 6 || !accounts.length) return null;

  const amountMatch =
    text.match(/(?:egp|le|l\.e\.?|ج\.?م|جنيه)\s*([\d,]+(?:\.\d{1,2})?)/i) ||
    text.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:egp|le|l\.e\.?|ج\.?م|جنيه)/i) ||
    text.match(/(?:بمبلغ|مبلغ|amount|paid|debited|credited|received|transferred)[:\s]*([\d,]+(?:\.\d{1,2})?)/i);

  const rawNum = amountMatch?.[1]?.replace(/,/g, "");
  const amount = rawNum ? Number(rawNum) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const lower = text.toLowerCase();
  const isIncome = /(?:استلمت|تم ايداع|تم إيداع|تم استلام|تم تحويل.*إلى|تم تحويل.*الى|credited|received|deposited|deposit)/i.test(text);
  const isExpense = /(?:تم خصم|تم دفع|تم شراء|تم تحويل.*من|مدفوعات|سحب|debited|purchase|spent|payment|paid|withdrawn|debit)/i.test(text);
  const kind: ParsedEntry["kind"] = isIncome && !isExpense ? "income" : "expense";

  // Pick best matching wallet/bank account
  let account = matchAccount(text, accounts);
  if (!account && /instapay|انستاباي|ipn/i.test(lower)) account = accounts.find((a) => a.type === "instapay");
  if (!account && /vodafone|فودافون|vf cash/i.test(lower)) account = accounts.find((a) => a.type === "vodafone" || a.type === "wallet");
  if (!account && /cib|nbe|الاهلي|الأهلي|بنك مصر|banque misr|qnb|hsbc|card|بطاقة/i.test(lower)) account = accounts.find((a) => a.type === "bank");
  account = account ?? accounts[0];

  // Extract merchant / counterparty
  const merchantMatch =
    text.match(/(?:at|from|to|لدى|من|إلى|الى|لـ|عند)\s+([A-Za-z0-9\u0600-\u06FF\s._-]{2,36}?)(?:\s+(?:on|date|في|بتاريخ|رقم|رصيد|bal|balance|\.|,|$))/i);
  const merchant = merchantMatch?.[1]?.trim().replace(/\s+/g, " ");
  const title = merchant || (kind === "income" ? "إيداع / استلام بنكي" : "عملية بنكية / محفظة");
  const dateInfo = extractRelativeDate(text);
  const categoryId = kind === "expense" ? suggestCategory(title, categories, transactions) ?? categories[0]?.id : undefined;

  return {
    kind,
    amount,
    title,
    accountId: account.id,
    categoryId,
    dateYmd: dateInfo.ymd,
    dateLabel: dateInfo.label,
    source: "sms",
    note: `مستخرجة من رسالة: ${raw.trim().slice(0, 80)}`,
  };
}

/* ---------------- Smart Budget Auto-Suggestion (Last 3 Months) ---------------- */

export function suggestSmartBudget(
  transactions: Transaction[],
  categories: Category[],
  anchorMonth: string,
): { total: number; categories: Record<string, number>; monthsUsed: number } {
  const prevMonths = [addMonths(anchorMonth, -1), addMonths(anchorMonth, -2), addMonths(anchorMonth, -3)];
  const statsList = prevMonths.map((m) => monthStats(transactions, m)).filter((s) => s.expense > 0);
  const monthsUsed = statsList.length;
  if (!monthsUsed) return { total: 0, categories: {}, monthsUsed: 0 };

  const round50 = (n: number) => Math.max(50, Math.round(n / 50) * 50);
  const catBudgets: Record<string, number> = {};
  let sum = 0;

  for (const cat of categories) {
    const avg = statsList.reduce((acc, s) => acc + (s.byCategory[cat.id] || 0), 0) / monthsUsed;
    if (avg >= 25) {
      const limit = round50(avg);
      catBudgets[cat.id] = limit;
      sum += limit;
    }
  }
  const avgTotal = statsList.reduce((acc, s) => acc + s.expense, 0) / monthsUsed;
  const total = Math.max(sum, round50(avgTotal));
  return { total, categories: catBudgets, monthsUsed };
}

/* ---------------- Goal Completion Date Predictor ---------------- */

export function predictGoalCompletion(
  goal: { id: string; target: number; saved: number; createdAt: string },
  transactions: Transaction[],
): { monthsLeft: number | null; expectedLabel: string | null; monthlyPace: number } {
  const remaining = Math.max(0, goal.target - goal.saved);
  if (remaining <= 0) return { monthsLeft: 0, expectedLabel: "مكتمل", monthlyPace: 0 };

  const deposits = transactions.filter((tx) => tx.kind === "save" && tx.refId === goal.id);
  const sixMonthsAgo = addDaysYmd(localDay(), -180);
  const recent = deposits.filter((tx) => localDay(new Date(tx.date)) >= sixMonthsAgo);
  const source = recent.length ? recent : deposits;
  if (!source.length) return { monthsLeft: null, expectedLabel: null, monthlyPace: 0 };

  const totalDep = source.reduce((s, tx) => s + tx.amount, 0);
  const earliest = source.reduce((min, tx) => (tx.date < min ? tx.date : min), source[0].date);
  const spanDays = Math.max(30, diffDays(localDay(new Date(earliest)), localDay()));
  const monthlyPace = totalDep / (spanDays / 30);
  if (monthlyPace <= 1) return { monthsLeft: null, expectedLabel: null, monthlyPace: 0 };

  const monthsLeft = Math.min(120, Math.ceil(remaining / monthlyPace));
  const targetMonth = addMonths(currentMonthKey(), monthsLeft);
  return { monthsLeft, expectedLabel: monthLabel(targetMonth), monthlyPace: Math.round(monthlyPace) };
}

/* ---------------- Debt WhatsApp Summary Formatter ---------------- */

export function formatDebtWhatsAppSummary(debt: {
  direction: "lent" | "borrowed";
  person: string;
  amount: number;
  dueDate?: string;
}, paid: number, remaining: number): string {
  const header =
    debt.direction === "lent"
      ? `ملخص حساب مع ${debt.person} (مستحق لي):`
      : `ملخص حساب مع ${debt.person} (مستحق عليّ):`;
  const lines = [
    header,
    `• المبلغ الأصلي: ${formatMoney(debt.amount)}`,
    `• المدفوع حتى الآن: ${formatMoney(paid)}`,
    `• المتبقي: ${formatMoney(remaining)}`,
  ];
  if (debt.dueDate && remaining > 0) {
    lines.push(`• موعد السداد: ${debt.dueDate.slice(0, 10)}`);
  }
  lines.push("— عبر تطبيق مصروفاتي");
  return lines.join("\n");
}

/* ---------------- Financial Health Score (0..100) ---------------- */

export interface FinancialHealthScore {
  score: number;
  label: string;
  tone: "income" | "warning" | "expense";
  pillars: { name: string; score: number; max: number; detail: string }[];
}

export function computeFinancialHealthScore(
  data: FinanceData,
  balances: Record<string, number>,
  month: string,
): FinancialHealthScore {
  const stats = cycleStats(data.transactions, month, data.settings.cycleStartDay || 1);
  const liquid = Object.values(balances).reduce((s, v) => s + v, 0);

  // 1. Savings rate (35 pts)
  const saveRate = stats.income > 0 ? Math.max(0, stats.net / stats.income) : 0;
  const savingsPts = stats.income > 0 ? Math.min(35, Math.round((saveRate / 0.25) * 35)) : 15;

  // 2. Budget discipline (25 pts)
  const budgetTotal = data.budgets[month]?.total;
  let budgetPts = 15;
  let budgetDetail = "لم تحدد ميزانية للشهر";
  if (budgetTotal && budgetTotal > 0) {
    const ratio = stats.expense / budgetTotal;
    budgetPts = ratio <= 0.85 ? 25 : ratio <= 1 ? 20 : Math.max(0, Math.round(25 - (ratio - 1) * 45));
    budgetDetail = `${Math.round(ratio * 100)}% مستخدم من السقف`;
  }

  // 3. Debt & installment burden (20 pts)
  const monthlyInst = data.installments
    .filter((i) => i.paidCount < i.totalCount)
    .reduce((s, i) => s + i.installmentAmount, 0);
  const burdenRatio = stats.income > 0 ? monthlyInst / stats.income : monthlyInst > 0 ? 0.5 : 0;
  const debtPts = burdenRatio === 0 ? 20 : burdenRatio <= 0.2 ? 17 : burdenRatio <= 0.35 ? 11 : 4;

  // 4. Liquidity cushion vs monthly spend (20 pts)
  const monthlyRef = Math.max(stats.expense, 1);
  const monthsCovered = liquid > 0 ? liquid / monthlyRef : 0;
  const cushionPts = stats.expense === 0 ? (liquid > 0 ? 20 : 12) : Math.min(20, Math.round((monthsCovered / 3) * 20));

  const score = Math.min(100, Math.max(0, savingsPts + budgetPts + debtPts + cushionPts));
  const label = score >= 80 ? "صحة مالية ممتازة" : score >= 60 ? "وضع مالي جيد" : score >= 40 ? "يحتاج تحسين" : "يحتاج انتباه عاجل";
  const tone: FinancialHealthScore["tone"] = score >= 75 ? "income" : score >= 45 ? "warning" : "expense";

  return {
    score,
    label,
    tone,
    pillars: [
      { name: "معدل الادخار", score: savingsPts, max: 35, detail: stats.income > 0 ? `${Math.round(saveRate * 100)}% من الدخل` : "بدون دخل مسجّل" },
      { name: "الالتزام بالميزانية", score: budgetPts, max: 25, detail: budgetDetail },
      { name: "عبء الأقساط", score: debtPts, max: 20, detail: monthlyInst > 0 ? `${formatMoney(monthlyInst)}/شهر` : "بدون أقساط نشطة" },
      { name: "هامش السيولة", score: cushionPts, max: 20, detail: `${formatNumber(Math.min(monthsCovered, 12), 1)} شهر تغطية` },
    ],
  };
}

/* ---------------- Weekday Spending Analysis ---------------- */

export function computeWeekdaySpending(
  transactions: Transaction[],
  month: string,
  cycleStartDay = 1,
): { dayIndex: number; label: string; amount: number; isWeekend: boolean }[] {
  const { list } = cycleStats(transactions, month, cycleStartDay);
  const labels = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
  const sums = new Array(7).fill(0) as number[];
  for (const tx of list) {
    if (!isExpenseLike(tx)) continue;
    const d = new Date(tx.date).getDay();
    if (d >= 0 && d <= 6) sums[d] += tx.amount;
  }
  // Order Saturday -> Friday (Egyptian week!)
  const order = [6, 0, 1, 2, 3, 4, 5];
  return order.map((dayIndex) => ({
    dayIndex,
    label: labels[dayIndex],
    amount: Math.round(sums[dayIndex]),
    isWeekend: dayIndex === 5 || dayIndex === 6,
  }));
}
