import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  Account,
  AccountType,
  Budget,
  Category,
  Debt,
  FinanceData,
  Goal,
  Transaction,
  TransactionInput,
} from "@/types";
import { createEmptyData, loadData, saveData, parseBackup, buildBackupPayload } from "@/lib/storage";
import { computeBalances, computeNetWorth, monthStats } from "@/lib/selectors";
import { uid } from "@/lib/format";

interface AccountInput {
  name: string;
  type: AccountType;
  openingBalance: number;
  color: string;
  icon: string;
}

interface CategoryInput {
  name: string;
  icon: string;
  color: string;
}

interface DebtInput {
  direction: "lent" | "borrowed";
  person: string;
  amount: number;
  date: string;
  dueDate?: string;
  note?: string;
  accountId: string;
}

interface DebtPaymentInput {
  amount: number;
  date: string;
  accountId: string;
}

interface GoalInput {
  name: string;
  target: number;
  color: string;
  icon: string;
  note?: string;
}

interface FinanceContextValue {
  data: FinanceData;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  goals: Goal[];
  balances: Record<string, number>;
  netWorth: number;
  addAccount: (input: AccountInput) => void;
  updateAccount: (id: string, input: AccountInput) => void;
  deleteAccount: (id: string) => void;
  addCategory: (input: CategoryInput) => void;
  updateCategory: (id: string, input: CategoryInput) => void;
  deleteCategory: (id: string) => void;
  addTransaction: (input: TransactionInput) => void;
  updateTransaction: (id: string, input: TransactionInput) => void;
  deleteTransaction: (id: string) => void;
  getBudget: (month: string) => Budget;
  setBudgetTotal: (month: string, total: number | null) => void;
  setCategoryBudget: (month: string, categoryId: string, amount: number | null) => void;
  closeMonth: (month: string) => void;
  reopenMonth: (month: string) => void;
  addDebt: (input: DebtInput) => void;
  payDebt: (debtId: string, input: DebtPaymentInput) => boolean;
  deleteDebt: (debtId: string) => void;
  addGoal: (input: GoalInput) => void;
  depositToGoal: (goalId: string, amount: number, accountId: string) => boolean;
  withdrawFromGoal: (goalId: string, amount: number, accountId: string) => boolean;
  deleteGoal: (goalId: string, refundAccountId?: string) => void;
  setTheme: (theme: "light" | "dark") => void;
  exportBackup: () => string;
  importBackup: (text: string) => void;
  resetAll: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const emptyBudget: Budget = { total: null, categories: {} };

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FinanceData>(() => loadData());

  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [data.settings.theme]);

  const addAccount = useCallback((input: AccountInput) => {
    setData((prev) => ({
      ...prev,
      accounts: [
        ...prev.accounts,
        {
          id: uid("acc"),
          name: input.name.trim() || "حساب",
          type: input.type,
          openingBalance: input.openingBalance || 0,
          color: input.color,
          icon: input.icon,
        },
      ],
    }));
  }, []);

  const updateAccount = useCallback((id: string, input: AccountInput) => {
    setData((prev) => ({
      ...prev,
      accounts: prev.accounts.map((account) =>
        account.id === id
          ? {
              ...account,
              name: input.name.trim() || account.name,
              type: input.type,
              openingBalance: input.openingBalance || 0,
              color: input.color,
              icon: input.icon,
            }
          : account,
      ),
    }));
  }, []);

  const deleteAccount = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((account) => account.id !== id),
      transactions: prev.transactions.filter((tx) => tx.accountId !== id && tx.toAccountId !== id),
      debts: prev.debts.map((debt) => ({
        ...debt,
        payments: debt.payments.filter((payment) => payment.accountId !== id),
      })),
    }));
  }, []);

  const addCategory = useCallback((input: CategoryInput) => {
    setData((prev) => ({
      ...prev,
      categories: [
        ...prev.categories,
        {
          id: uid("cat"),
          name: input.name.trim() || "تصنيف",
          icon: input.icon,
          color: input.color,
        },
      ],
    }));
  }, []);

  const updateCategory = useCallback((id: string, input: CategoryInput) => {
    setData((prev) => ({
      ...prev,
      categories: prev.categories.map((category) =>
        category.id === id
          ? { ...category, name: input.name.trim() || category.name, icon: input.icon, color: input.color }
          : category,
      ),
    }));
  }, []);

  const deleteCategory = useCallback((id: string) => {
    setData((prev) => {
      const fallback = prev.categories.find((category) => category.id !== id);
      return {
        ...prev,
        categories: prev.categories.filter((category) => category.id !== id),
        transactions: prev.transactions.map((tx) =>
          tx.categoryId === id ? { ...tx, categoryId: fallback?.id } : tx,
        ),
      };
    });
  }, []);

  const addTransaction = useCallback((input: TransactionInput) => {
    const amount = Math.abs(input.amount);
    if (!amount || !input.accountId) return;
    const transaction: Transaction = {
      id: uid("tx"),
      kind: input.kind,
      amount,
      title: input.title.trim() || (input.kind === "income" ? "دخل" : input.kind === "transfer" ? "تحويل" : "مصروف"),
      date: input.date || new Date().toISOString(),
      accountId: input.accountId,
      toAccountId: input.kind === "transfer" ? input.toAccountId : undefined,
      categoryId: input.kind === "expense" ? input.categoryId : input.categoryId || undefined,
      note: input.note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, transactions: [transaction, ...prev.transactions] }));
  }, []);

  const updateTransaction = useCallback((id: string, input: TransactionInput) => {
    const amount = Math.abs(input.amount);
    if (!amount) return;
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) =>
        tx.id === id
          ? {
              ...tx,
              kind: input.kind,
              amount,
              title: input.title.trim() || tx.title,
              date: input.date,
              accountId: input.accountId,
              toAccountId: input.kind === "transfer" ? input.toAccountId : undefined,
              categoryId: input.categoryId || undefined,
              note: input.note?.trim() || undefined,
            }
          : tx,
      ),
    }));
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setData((prev) => {
      const target = prev.transactions.find((tx) => tx.id === id);
      let debts = prev.debts;
      let goals = prev.goals;
      if (target?.refId) {
        if (target.kind === "debt_in" || target.kind === "debt_out") {
          debts = prev.debts.map((debt) =>
            debt.id === target.refId
              ? { ...debt, payments: debt.payments.filter((payment) => payment.id !== target.id) }
              : debt,
          );
        }
        if (target.kind === "save") {
          goals = prev.goals.map((goal) =>
            goal.id === target.refId ? { ...goal, saved: Math.max(0, goal.saved - target.amount) } : goal,
          );
        }
        if (target.kind === "save_out") {
          goals = prev.goals.map((goal) =>
            goal.id === target.refId ? { ...goal, saved: goal.saved + target.amount } : goal,
          );
        }
      }
      return {
        ...prev,
        transactions: prev.transactions.filter((tx) => tx.id !== id),
        debts,
        goals,
      };
    });
  }, []);

  const getBudget = useCallback(
    (month: string): Budget => data.budgets[month] || emptyBudget,
    [data.budgets],
  );

  const setBudgetTotal = useCallback((month: string, total: number | null) => {
    setData((prev) => {
      const current = prev.budgets[month] || emptyBudget;
      return {
        ...prev,
        budgets: {
          ...prev.budgets,
          [month]: { ...current, total: total && total > 0 ? total : null },
        },
      };
    });
  }, []);

  const setCategoryBudget = useCallback((month: string, categoryId: string, amount: number | null) => {
    setData((prev) => {
      const current = prev.budgets[month] || emptyBudget;
      const categories = { ...current.categories };
      if (amount && amount > 0) categories[categoryId] = amount;
      else delete categories[categoryId];
      return {
        ...prev,
        budgets: { ...prev.budgets, [month]: { ...current, categories } },
      };
    });
  }, []);

  const closeMonth = useCallback((month: string) => {
    setData((prev) => {
      const stats = monthStats(prev.transactions, month);
      return {
        ...prev,
        closures: {
          ...prev.closures,
          [month]: {
            month,
            closedAt: new Date().toISOString(),
            income: stats.income,
            expense: stats.expense,
            net: stats.net,
          },
        },
      };
    });
  }, []);

  const reopenMonth = useCallback((month: string) => {
    setData((prev) => {
      const closures = { ...prev.closures };
      delete closures[month];
      return { ...prev, closures };
    });
  }, []);

  const addDebt = useCallback((input: DebtInput) => {
    const amount = Math.abs(input.amount);
    if (!amount || !input.person.trim() || !input.accountId) return;
    const debtId = uid("debt");
    const date = input.date || new Date().toISOString();
    const debt: Debt = {
      id: debtId,
      direction: input.direction,
      person: input.person.trim(),
      amount,
      date,
      dueDate: input.dueDate || undefined,
      note: input.note?.trim() || undefined,
      payments: [],
      createdAt: new Date().toISOString(),
    };
    const transaction: Transaction = {
      id: uid("tx"),
      kind: input.direction === "lent" ? "lend" : "borrow",
      amount,
      title:
        input.direction === "lent" ? `إقراض ${debt.person}` : `اقتراض من ${debt.person}`,
      date,
      accountId: input.accountId,
      note: debt.note,
      refId: debtId,
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      debts: [debt, ...prev.debts],
      transactions: [transaction, ...prev.transactions],
    }));
  }, []);

  const payDebt = useCallback((debtId: string, input: DebtPaymentInput) => {
    let success = false;
    setData((prev) => {
      const debt = prev.debts.find((item) => item.id === debtId);
      if (!debt || !input.accountId) return prev;
      const paid = debt.payments.reduce((sum, payment) => sum + payment.amount, 0);
      const remaining = Math.max(debt.amount - paid, 0);
      const amount = Math.abs(input.amount);
      if (!amount || amount > remaining + 0.001) return prev;
      success = true;
      const paymentId = uid("pay");
      const payment = {
        id: paymentId,
        amount,
        date: input.date || new Date().toISOString(),
        accountId: input.accountId,
      };
      const transaction: Transaction = {
        id: paymentId,
        kind: debt.direction === "lent" ? "debt_in" : "debt_out",
        amount,
        title:
          debt.direction === "lent" ? `استلام سداد من ${debt.person}` : `سداد دين لـ ${debt.person}`,
        date: payment.date,
        accountId: input.accountId,
        refId: debtId,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        debts: prev.debts.map((item) =>
          item.id === debtId ? { ...item, payments: [...item.payments, payment] } : item,
        ),
        transactions: [transaction, ...prev.transactions],
      };
    });
    return success;
  }, []);

  const deleteDebt = useCallback((debtId: string) => {
    setData((prev) => ({
      ...prev,
      debts: prev.debts.filter((debt) => debt.id !== debtId),
      transactions: prev.transactions.filter((tx) => tx.refId !== debtId),
    }));
  }, []);

  const addGoal = useCallback((input: GoalInput) => {
    if (!input.name.trim() || !input.target) return;
    setData((prev) => ({
      ...prev,
      goals: [
        ...prev.goals,
        {
          id: uid("goal"),
          name: input.name.trim(),
          target: Math.abs(input.target),
          saved: 0,
          color: input.color,
          icon: input.icon,
          note: input.note?.trim() || undefined,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  }, []);

  const depositToGoal = useCallback((goalId: string, amount: number, accountId: string) => {
    let success = false;
    setData((prev) => {
      const goal = prev.goals.find((item) => item.id === goalId);
      const value = Math.abs(amount);
      if (!goal || !value || !accountId) return prev;
      success = true;
      const transaction: Transaction = {
        id: uid("tx"),
        kind: "save",
        amount: value,
        title: `إيداع في هدف: ${goal.name}`,
        date: new Date().toISOString(),
        accountId,
        refId: goalId,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        goals: prev.goals.map((item) =>
          item.id === goalId ? { ...item, saved: item.saved + value } : item,
        ),
        transactions: [transaction, ...prev.transactions],
      };
    });
    return success;
  }, []);

  const withdrawFromGoal = useCallback((goalId: string, amount: number, accountId: string) => {
    let success = false;
    setData((prev) => {
      const goal = prev.goals.find((item) => item.id === goalId);
      const value = Math.abs(amount);
      if (!goal || !value || !accountId || value > goal.saved + 0.001) return prev;
      success = true;
      const transaction: Transaction = {
        id: uid("tx"),
        kind: "save_out",
        amount: value,
        title: `سحب من هدف: ${goal.name}`,
        date: new Date().toISOString(),
        accountId,
        refId: goalId,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        goals: prev.goals.map((item) =>
          item.id === goalId ? { ...item, saved: Math.max(0, item.saved - value) } : item,
        ),
        transactions: [transaction, ...prev.transactions],
      };
    });
    return success;
  }, []);

  const deleteGoal = useCallback((goalId: string, refundAccountId?: string) => {
    setData((prev) => {
      const goal = prev.goals.find((item) => item.id === goalId);
      if (!goal) return prev;
      let transactions = prev.transactions;
      if (goal.saved > 0 && refundAccountId) {
        transactions = [
          {
            id: uid("tx"),
            kind: "save_out",
            amount: goal.saved,
            title: `استرداد مدخرات: ${goal.name}`,
            date: new Date().toISOString(),
            accountId: refundAccountId,
            createdAt: new Date().toISOString(),
          },
          ...transactions,
        ];
      }
      return {
        ...prev,
        goals: prev.goals.filter((item) => item.id !== goalId),
        transactions,
      };
    });
  }, []);

  const setTheme = useCallback((theme: "light" | "dark") => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, theme } }));
  }, []);

  const exportBackup = useCallback(() => {
    const payload = buildBackupPayload(data);
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, lastBackupAt: new Date().toISOString() },
    }));
    return payload;
  }, [data]);

  const importBackup = useCallback((text: string) => {
    const parsed = parseBackup(text);
    setData((prev) => ({
      ...parsed,
      settings: { ...parsed.settings, theme: prev.settings.theme },
    }));
  }, []);

  const resetAll = useCallback(() => {
    setData((prev) => {
      const fresh = createEmptyData();
      return { ...fresh, settings: { ...fresh.settings, theme: prev.settings.theme } };
    });
  }, []);

  const balances = useMemo(
    () => computeBalances(data.accounts, data.transactions),
    [data.accounts, data.transactions],
  );

  const netWorth = useMemo(() => computeNetWorth(data), [data]);

  const value: FinanceContextValue = {
    data,
    accounts: data.accounts,
    categories: data.categories,
    transactions: data.transactions,
    debts: data.debts,
    goals: data.goals,
    balances,
    netWorth,
    addAccount,
    updateAccount,
    deleteAccount,
    addCategory,
    updateCategory,
    deleteCategory,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    getBudget,
    setBudgetTotal,
    setCategoryBudget,
    closeMonth,
    reopenMonth,
    addDebt,
    payDebt,
    deleteDebt,
    addGoal,
    depositToGoal,
    withdrawFromGoal,
    deleteGoal,
    setTheme,
    exportBackup,
    importBackup,
    resetAll,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) throw new Error("useFinance must be used inside FinanceProvider");
  return context;
}

