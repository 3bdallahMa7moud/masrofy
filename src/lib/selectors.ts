import { localDay } from "@/lib/ledger";
import type { AssetHolding, Debt, FinanceData, Gam3eya, Goal, Installment, RecurringItem, Transaction } from "@/types";
import { daysInMonth, monthKeyOf } from "@/lib/format";

export interface AccountEffect {
  accountId: string;
  delta: number;
}

export const DEBT_PAYMENT_CATEGORY_ID = "__debt_payment__";

export function isExpenseLike(tx: Transaction): boolean {
  return tx.kind === "expense" || (tx.kind === "debt_out" && tx.countAsExpense !== false);
}

export function txEffects(tx: Transaction): AccountEffect[] {
  const amount = Math.abs(tx.amount);
  switch (tx.kind) {
    case "expense":
    case "lend":
    case "debt_out":
    case "save":
      return [{ accountId: tx.accountId, delta: -amount }];
    case "income":
    case "borrow":
    case "debt_in":
    case "save_out":
      return [{ accountId: tx.accountId, delta: amount }];
    case "transfer":
      return tx.toAccountId
        ? [
            { accountId: tx.accountId, delta: -amount },
            { accountId: tx.toAccountId, delta: amount },
          ]
        : [{ accountId: tx.accountId, delta: -amount }];
    default:
      return [];
  }
}

export function computeBalances(
  accounts: FinanceData["accounts"],
  transactions: Transaction[],
): Record<string, number> {
  const balances: Record<string, number> = {};
  accounts.forEach((account) => {
    balances[account.id] = account.openingBalance || 0;
  });
  transactions.forEach((tx) => {
    txEffects(tx).forEach((effect) => {
      if (!effect.accountId) return;
      balances[effect.accountId] = (balances[effect.accountId] || 0) + effect.delta;
    });
  });
  return balances;
}

export function monthTransactions(transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((tx) => monthKeyOf(tx.date) === month);
}

export interface MonthStats {
  income: number;
  expense: number;
  net: number;
  count: number;
  byCategory: Record<string, number>;
  byDay: number[];
  expenseCount: number;
  incomeCount: number;
  largestExpense: Transaction | null;
}

export function monthStats(transactions: Transaction[], month: string): MonthStats {
  const list = monthTransactions(transactions, month);
  const days = daysInMonth(month);
  const byDay = new Array(days).fill(0) as number[];
  const byCategory: Record<string, number> = {};
  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let largestExpense: Transaction | null = null;

  list.forEach((tx) => {
    if (tx.kind === "income") {
      income += tx.amount;
      incomeCount += 1;
    }
    if (isExpenseLike(tx)) {
      expense += tx.amount;
      expenseCount += 1;
      if (tx.kind === "expense" && tx.splits) {
        for (const part of tx.splits)
          byCategory[part.categoryId] = (byCategory[part.categoryId] || 0) + part.amount;
      } else {
        const key = tx.kind === "debt_out" ? DEBT_PAYMENT_CATEGORY_ID : tx.categoryId || "other";
        byCategory[key] = (byCategory[key] || 0) + tx.amount;
      }
      const day = new Date(tx.date).getDate();
      if (byDay[day - 1] !== undefined) byDay[day - 1] += tx.amount;
      if (!largestExpense || tx.amount > largestExpense.amount) largestExpense = tx;
    }
  });

  return {
    income,
    expense,
    net: income - expense,
    count: list.length,
    byCategory,
    byDay,
    expenseCount,
    incomeCount,
    largestExpense,
  };
}

export function debtPaid(debt: Debt): number {
  return debt.payments.reduce((sum, payment) => sum + payment.amount, 0);
}

export function debtRemaining(debt: Debt): number {
  return Math.max(debt.amount - debtPaid(debt), 0);
}

export function debtsTotals(debts: Debt[]): { lentOutstanding: number; borrowedOutstanding: number } {
  let lentOutstanding = 0;
  let borrowedOutstanding = 0;
  debts.forEach((debt) => {
    if (debt.direction === "lent") lentOutstanding += debtRemaining(debt);
    else borrowedOutstanding += debtRemaining(debt);
  });
  return { lentOutstanding, borrowedOutstanding };
}

export function goalsTotal(goals: Goal[]): number {
  return goals.reduce((sum, goal) => sum + goal.saved, 0);
}

export function assetsTotals(assets: AssetHolding[]): { value: number; cost: number; profit: number } {
  let value = 0;
  let cost = 0;
  assets.forEach((asset) => {
    value += asset.quantity * asset.currentPricePerUnit;
    cost += asset.quantity * asset.buyPricePerUnit;
  });
  return { value, cost, profit: value - cost };
}

export function installmentsSummary(installments: Installment[]): {
  remainingTotal: number;
  monthlyBurden: number;
  activeCount: number;
} {
  let remainingTotal = 0;
  let monthlyBurden = 0;
  let activeCount = 0;
  installments.forEach((item) => {
    const left = Math.max(0, item.totalCount - item.paidCount);
    if (left > 0) {
      activeCount += 1;
      remainingTotal += left * item.installmentAmount;
      monthlyBurden += item.installmentAmount;
    }
  });
  return { remainingTotal, monthlyBurden, activeCount };
}

export function recurringMonthlyTotals(items: RecurringItem[]): { expense: number; income: number; dueCount: number } {
  const today = localDay();
  let expense = 0;
  let income = 0;
  let dueCount = 0;
  items.forEach((item) => {
    if (!item.active) return;
    const monthly =
      item.cadence === "weekly"
        ? (item.amount * 52) / 12
        : item.cadence === "yearly"
          ? item.amount / 12
          : item.amount;
    if (item.kind === "expense") expense += monthly;
    else income += monthly;
    if (item.nextDueDate <= today) dueCount += 1;
  });
  return { expense, income, dueCount };
}

export function gam3eyasNetBalance(gam3eyas: Gam3eya[]): number {
  return gam3eyas.reduce((sum, g) => {
    const paidIn = g.paidMonths.length * g.monthlyShare;
    const payout = g.received ? g.totalMembers * g.monthlyShare : 0;
    return sum + (paidIn - payout);
  }, 0);
}

export function computeNetWorth(data: FinanceData): number {
  const balances = computeBalances(data.accounts, data.transactions);
  const accountsTotalValue = Object.values(balances).reduce((sum, value) => sum + value, 0);
  const { lentOutstanding, borrowedOutstanding } = debtsTotals(data.debts);
  const { value: assetsValue } = assetsTotals(data.assets);
  return accountsTotalValue + goalsTotal(data.goals) + assetsValue + gam3eyasNetBalance(data.gam3eyas) + lentOutstanding - borrowedOutstanding;
}

export function accountsTotal(data: FinanceData): number {
  const balances = computeBalances(data.accounts, data.transactions);
  return Object.values(balances).reduce((sum, value) => sum + value, 0);
}

export function monthlySeries(
  transactions: Transaction[],
  months: string[],
): { month: string; income: number; expense: number; net: number }[] {
  return months.map((month) => {
    const stats = monthStats(transactions, month);
    return { month, income: stats.income, expense: stats.expense, net: stats.net };
  });
}

export function daysElapsedInMonth(month: string): number {
  const now = new Date();
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  if (month === currentKey) return now.getDate();
  if (month > currentKey) return 0;
  return daysInMonth(month);
}

export function dailyAverage(transactions: Transaction[], month: string): number {
  const stats = monthStats(transactions, month);
  const elapsed = daysElapsedInMonth(month);
  if (!elapsed) return 0;
  return stats.expense / elapsed;
}

export function accountTransactions(transactions: Transaction[], accountId: string): Transaction[] {
  return transactions.filter(
    (tx) => tx.accountId === accountId || tx.toAccountId === accountId,
  );
}
