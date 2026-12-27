import type { Debt, FinanceData, Goal, Transaction } from "@/types";
import { daysInMonth, monthKeyOf } from "@/lib/format";

export interface AccountEffect {
  accountId: string;
  delta: number;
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
    if (tx.kind === "expense") {
      expense += tx.amount;
      expenseCount += 1;
      const key = tx.categoryId || "other";
      byCategory[key] = (byCategory[key] || 0) + tx.amount;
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

export function computeNetWorth(data: FinanceData): number {
  const balances = computeBalances(data.accounts, data.transactions);
  const accountsTotal = Object.values(balances).reduce((sum, value) => sum + value, 0);
  const { lentOutstanding, borrowedOutstanding } = debtsTotals(data.debts);
  return accountsTotal + goalsTotal(data.goals) + lentOutstanding - borrowedOutstanding;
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