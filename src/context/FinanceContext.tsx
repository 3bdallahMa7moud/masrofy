import { repeatInput, replaceCategory } from "@/lib/transactionTools";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useMemo,
  type ReactNode,
} from "react";
import type {
  Account,
  AccountType,
  AssetHolding,
  AssetKind,
  Budget,
  Category,
  Debt,
  DisplayUnit,
  FinanceData,
  Gam3eya,
  Goal,
  Installment,
  QuickPreset,
  RecurringCadence,
  RecurringItem,
  Transaction,
  TransactionInput,
} from "@/types";
import {
  createEmptyData,
  parseBackup,
  buildBackupPayload,
} from "@/lib/storage";
import { useVault } from "./useVault";
import { advanceDateYmd, canRemoveAccount, validInput, removalError, removeTransaction, localDay } from "@/lib/ledger";
import { useAuth } from "@/components/auth/LoginGate";
import { computeBalances, computeNetWorth, monthStats } from "@/lib/selectors";
import { formatMoney, uid } from "@/lib/format";

export type CloudSyncState = "local" | "loading" | "syncing" | "synced" | "error";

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
  accountId?: string;
  affectBalance?: boolean;
}

interface DebtPaymentInput {
  amount: number;
  date: string;
  accountId: string;
  countAsExpense?: boolean;
}

interface GoalInput {
  name: string;
  target: number;
  color: string;
  icon: string;
  note?: string;
}

type PresetInput = Omit<QuickPreset, "id">;

interface RecurringInput {
  title: string;
  kind: "expense" | "income";
  amount: number;
  categoryId?: string;
  accountId: string;
  cadence: RecurringCadence;
  nextDueDate: string;
  note?: string;
}

interface InstallmentInput {
  title: string;
  provider?: string;
  installmentAmount: number;
  totalCount: number;
  paidCount?: number;
  nextDueDate: string;
  accountId: string;
  categoryId?: string;
  note?: string;
}

interface AssetInput {
  name: string;
  kind: AssetKind;
  quantity: number;
  unit: string;
  buyPricePerUnit: number;
  currentPricePerUnit: number;
  note?: string;
}

interface Gam3eyaInput {
  name: string;
  monthlyShare: number;
  totalMembers: number;
  myTurn: number;
  startMonth: string;
  accountId: string;
  note?: string;
}

interface PreferencesInput {
  cycleStartDay?: number;
  displayUnit?: DisplayUnit;
  safetyBuffer?: number;
  savingsTargetPct?: number;
}

interface FinanceContextValue {
  data: FinanceData;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  debts: Debt[];
  goals: Goal[];
  presets: QuickPreset[];
  recurring: RecurringItem[];
  installments: Installment[];
  assets: AssetHolding[];
  gam3eyas: Gam3eya[];
  balances: Record<string, number>;
  netWorth: number;
  addAccount: (input: AccountInput) => void;
  updateAccount: (id: string, input: AccountInput) => void;
  deleteAccount: (id: string) => void;
  addCategory: (input: CategoryInput) => void;
  updateCategory: (id: string, input: CategoryInput) => void;
  deleteCategory: (id: string) => void;
  addTransaction: (input: TransactionInput) => boolean;
  updateTransaction: (id: string, input: TransactionInput) => boolean;
  deleteTransaction: (id: string, restoredDate?: string) => void;
  bulkUpdateCategory: (ids: string[], categoryId: string) => number;
  bulkDeleteTransactions: (ids: string[]) => number;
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
  addPreset: (input: PresetInput) => boolean;
  updatePreset: (id: string, input: PresetInput) => boolean;
  deletePreset: (id: string) => void;
  triggerPreset: (id: string) => boolean;
  addRecurring: (input: RecurringInput) => void;
  toggleRecurring: (id: string) => void;
  logRecurringNow: (id: string) => boolean;
  deleteRecurring: (id: string) => void;
  addInstallment: (input: InstallmentInput) => void;
  payInstallmentNext: (id: string) => boolean;
  deleteInstallment: (id: string) => void;
  addAsset: (input: AssetInput) => void;
  updateAsset: (id: string, input: AssetInput) => void;
  updateAssetKindPrice: (kind: AssetKind, pricePerUnit: number) => void;
  applyAssetMarketRates: (map: Partial<Record<AssetKind, number>>) => number;
  deleteAsset: (id: string) => void;
  addGam3eya: (input: Gam3eyaInput) => void;
  payGam3eyaMonth: (id: string, month: string) => boolean;
  toggleGam3eyaReceived: (id: string) => void;
  deleteGam3eya: (id: string) => void;
  updatePreferences: (patch: PreferencesInput) => void;
  setTheme: (theme: "light" | "dark") => void;
  setPrivacyMode: (enabled: boolean) => void;
  togglePrivacyMode: () => void;
  exportBackup: () => string;
  importBackup: (text: string) => void;
  replaceDataDirect: (next: FinanceData) => void;
  resetAll: () => void;
  syncState: CloudSyncState;
  lastSyncedAt: string | null;
  syncError: string | null;
  syncNow: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const emptyBudget: Budget = { total: null, categories: {} };

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const { data, dataRef, setData, syncState, syncError, syncNow, lastSyncedAt, blocked, notice } = useVault(userId);
  const [undo, setUndo] = useState<Transaction | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 12000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [data.settings.theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.privacyMode) root.classList.add("privacy-mode");
    else root.classList.remove("privacy-mode");
  }, [data.settings.privacyMode]);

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
    setData(prev => canRemoveAccount(prev, id) ? {
      ...prev,
      accounts: prev.accounts.filter(a => a.id !== id),
      transactions: prev.transactions.filter(tx => tx.accountId !== id),
    } : prev, true);
  }, [setData]);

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
        transactions: prev.transactions.map(tx => replaceCategory(tx, id, fallback?.id)),
        presets: prev.presets.map(item => replaceCategory(item, id, fallback?.id)),
        recurring: prev.recurring.map(item => replaceCategory(item, id, fallback?.id)),
        installments: prev.installments.map(item => replaceCategory(item, id, fallback?.id)),
      };
    });
  }, []);

  const addTransaction = useCallback((input: TransactionInput) => {
    if (!validInput(dataRef.current, input)) return false;
    const amount = Math.abs(input.amount);
    const transaction: Transaction = {
      id: uid("tx"),
      kind: input.kind,
      amount,
      title: input.title.trim() || (input.kind === "income" ? "دخل" : input.kind === "transfer" ? "تحويل" : "مصروف"),
      date: input.date || new Date().toISOString(),
      accountId: input.accountId,
      toAccountId: input.kind === "transfer" ? input.toAccountId : undefined,
      categoryId: input.categoryId || undefined,
      splits: input.splits,
      receipts: input.receipts,
      receiptIds: input.receiptIds,
      note: input.note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, transactions: [transaction, ...prev.transactions] }));
    setUndo(transaction);
    return true;
  }, [setData]);

  const updateTransaction = useCallback((id: string, input: TransactionInput) => {
    if (!validInput(dataRef.current, input)) return false;
    const amount = Math.abs(input.amount);
    if (!dataRef.current.transactions.some(tx => tx.id === id && !tx.refId && ["income", "expense", "transfer"].includes(tx.kind))) return false;
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) =>
        tx.id === id && !tx.refId && ["income", "expense", "transfer"].includes(tx.kind)
          ? {
              ...tx,
              kind: input.kind,
              amount,
              title: input.title.trim() || tx.title,
              date: input.date,
              accountId: input.accountId,
              toAccountId: input.kind === "transfer" ? input.toAccountId : undefined,
              categoryId: input.categoryId || undefined,
              splits: input.splits,
              receipts: input.receipts,
              receiptIds: input.receiptIds,
              note: input.note?.trim() || undefined,
            }
          : tx,
      ),
    }));
    return true;
  }, [setData]);

  const deleteTransaction = useCallback((id: string, restoredDate?: string) => {
    setData(prev => removeTransaction(prev, id, restoredDate));
  }, [setData]);

  const bulkUpdateCategory = useCallback((ids: string[], categoryId: string) => {
    const idSet = new Set(ids);
    if (!idSet.size || !dataRef.current.categories.some((c) => c.id === categoryId)) return 0;
    let count = 0;
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => {
        if (!idSet.has(tx.id) || tx.kind !== "expense" || tx.refId) return tx;
        count++;
        return { ...tx, categoryId, splits: undefined };
      }),
    }));
    return count;
  }, [setData]);

  const bulkDeleteTransactions = useCallback((ids: string[]) => {
    const unique = Array.from(new Set(ids));
    if (!unique.length) return 0;
    let removed = 0;
    setData((prev) => {
      let cur = prev;
      for (const id of unique) {
        const next = removeTransaction(cur, id);
        if (next !== cur) {
          cur = next;
          removed++;
        }
      }
      return cur;
    }, true);
    return removed;
  }, [setData]);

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
    const shouldAffectBalance = input.affectBalance === true;
    if (!amount || !input.person.trim()) return;
    if (shouldAffectBalance && !input.accountId) return;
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
    const nextTransactions: Transaction[] = shouldAffectBalance && input.accountId
      ? [
          {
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
          },
        ]
      : [];
    setData((prev) => ({
      ...prev,
      debts: [debt, ...prev.debts],
      transactions: [...nextTransactions, ...prev.transactions],
    }));
  }, []);

  const payDebt = useCallback((debtId: string, input: DebtPaymentInput) => {
    const currentDebt = dataRef.current.debts.find((item) => item.id === debtId);
    if (!currentDebt || !input.accountId) return false;
    const paid = currentDebt.payments.reduce((sum, payment) => sum + payment.amount, 0);
    const remaining = Math.max(currentDebt.amount - paid, 0);
    const amount = Math.abs(input.amount);
    if (!amount || amount > remaining + 0.001) return false;

    const paymentId = uid("pay");
    const paymentDate = input.date || new Date().toISOString();
    const isBorrowed = currentDebt.direction === "borrowed";
    const payment = {
      id: paymentId,
      amount,
      date: paymentDate,
      accountId: input.accountId,
    };
    const transaction: Transaction = {
      id: paymentId,
      kind: isBorrowed ? "debt_out" : "debt_in",
      amount,
      title: isBorrowed ? `سداد دين لـ ${currentDebt.person}` : `استلام سداد من ${currentDebt.person}`,
      date: paymentDate,
      accountId: input.accountId,
      refId: debtId,
      countAsExpense: isBorrowed ? input.countAsExpense !== false : undefined,
      createdAt: new Date().toISOString(),
    };

    setData((prev) => ({
      ...prev,
      debts: prev.debts.map((item) =>
        item.id === debtId ? { ...item, payments: [...item.payments, payment] } : item,
      ),
      transactions: [transaction, ...prev.transactions],
    }));
    setUndo(transaction);
    return true;
  }, []);

  const deleteDebt = useCallback((debtId: string) => {
    setData((prev) => ({
      ...prev,
      debts: prev.debts.filter((debt) => debt.id !== debtId),
      transactions: prev.transactions.filter((tx) => tx.refId !== debtId),
    }), true);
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
    const goal = dataRef.current.goals.find((item) => item.id === goalId);
    const value = Math.abs(amount);
    if (!goal || !value || !accountId) return false;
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
    setData((prev) => ({
      ...prev,
      goals: prev.goals.map((item) =>
        item.id === goalId ? { ...item, saved: item.saved + value } : item,
      ),
      transactions: [transaction, ...prev.transactions],
    }));
    setUndo(transaction);
    return true;
  }, []);

  const withdrawFromGoal = useCallback((goalId: string, amount: number, accountId: string) => {
    const goal = dataRef.current.goals.find((item) => item.id === goalId);
    const value = Math.abs(amount);
    if (!goal || !value || !accountId || value > goal.saved + 0.001) return false;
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
    setData((prev) => ({
      ...prev,
      goals: prev.goals.map((item) =>
        item.id === goalId ? { ...item, saved: Math.max(0, item.saved - value) } : item,
      ),
      transactions: [transaction, ...prev.transactions],
    }));
    setUndo(transaction);
    return true;
  }, []);

  const deleteGoal = useCallback((goalId: string, refundAccountId?: string) => {
    setData((prev) => {
      const goal = prev.goals.find((item) => item.id === goalId);
      if (!goal || (goal.saved > 0 && !prev.accounts.some(a => a.id === refundAccountId))) return prev;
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
            refId: goal.id,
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

  // --- Quick Presets ---
  const savePreset = useCallback((input: PresetInput, id?: string) => {
    if (!input.title.trim() || !validInput(dataRef.current, { ...input, date: new Date().toISOString() })) return false;
    if (id && !dataRef.current.presets.some(item => item.id === id)) return false;
    const preset: QuickPreset = {
      id: id ?? uid("pre"), title: input.title.trim(), kind: input.kind, amount: input.amount,
      accountId: input.accountId, toAccountId: input.kind === "transfer" ? input.toAccountId : undefined,
      categoryId: input.categoryId, splits: input.splits, note: input.note?.trim() || undefined,
      icon: input.icon || "ri-flashlight-line", color: input.color || "#2F7E6A",
    };
    setData(prev => ({
      ...prev,
      presets: id ? prev.presets.map(item => item.id === id ? preset : item) : [...prev.presets, preset],
    }));
    return true;
  }, [setData]);
  const addPreset = useCallback((input: PresetInput) => savePreset(input), [savePreset]);
  const updatePreset = useCallback((id: string, input: PresetInput) => savePreset(input, id), [savePreset]);

  const deletePreset = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      presets: prev.presets.filter((item) => item.id !== id),
    }));
  }, []);

  const triggerPreset = useCallback((id: string) => {
    const preset = dataRef.current.presets.find((item) => item.id === id);
    const input = preset && repeatInput(preset);
    return input ? addTransaction(input) : false;
  }, [addTransaction]);

  // --- Recurring & Subscriptions ---
  const addRecurring = useCallback((input: RecurringInput) => {
    const amount = Math.abs(input.amount);
    if (!input.title.trim() || !amount || !input.accountId) return;
    setData((prev) => ({
      ...prev,
      recurring: [
        {
          id: uid("rec"),
          title: input.title.trim(),
          kind: input.kind,
          amount,
          categoryId: input.categoryId || undefined,
          accountId: input.accountId,
          cadence: input.cadence,
          nextDueDate: input.nextDueDate || localDay(),
          active: true,
          note: input.note?.trim() || undefined,
          createdAt: new Date().toISOString(),
        },
        ...prev.recurring,
      ],
    }));
  }, []);

  const toggleRecurring = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      recurring: prev.recurring.map((item) =>
        item.id === id ? { ...item, active: !item.active } : item,
      ),
    }));
  }, []);

  const logRecurringNow = useCallback((id: string) => {
    const item = dataRef.current.recurring.find((entry) => entry.id === id);
    if (!item) return false;
    const nowIso = new Date().toISOString();
    const tx: Transaction = {
      id: uid("tx"),
      kind: item.kind,
      amount: item.amount,
      title: item.title,
      date: nowIso,
      accountId: item.accountId,
      categoryId: item.categoryId,
      previousLoggedAt: item.lastLoggedAt,
      note: item.note || "معاملة متكررة",
      refId: item.id,
      previousDueDate: item.nextDueDate,
      createdAt: nowIso,
    };
    setData((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      recurring: prev.recurring.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              anchorDay: entry.anchorDay ?? Number(entry.nextDueDate.slice(-2)),
              nextDueDate: advanceDateYmd(entry.nextDueDate, entry.cadence, entry.anchorDay),
              lastLoggedAt: nowIso,
            }
          : entry,
      ),
    }));
    setUndo(tx);
    return true;
  }, []);

  const deleteRecurring = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      recurring: prev.recurring.filter((item) => item.id !== id),
    }));
  }, []);

  // --- Installments ---
  const addInstallment = useCallback((input: InstallmentInput) => {
    const amount = Math.abs(input.installmentAmount);
    const totalCount = Math.max(1, Math.round(input.totalCount));
    const paidCount = Math.min(totalCount, Math.max(0, Math.round(input.paidCount || 0)));
    if (!input.title.trim() || !amount || !input.accountId) return;
    setData((prev) => ({
      ...prev,
      installments: [
        {
          id: uid("inst"),
          title: input.title.trim(),
          provider: input.provider?.trim() || undefined,
          installmentAmount: amount,
          totalCount,
          paidCount,
          nextDueDate: input.nextDueDate || localDay(),
          accountId: input.accountId,
          categoryId: input.categoryId || undefined,
          note: input.note?.trim() || undefined,
          createdAt: new Date().toISOString(),
        },
        ...prev.installments,
      ],
    }));
  }, []);

  const payInstallmentNext = useCallback((id: string) => {
    const item = dataRef.current.installments.find((entry) => entry.id === id);
    if (!item || item.paidCount >= item.totalCount) return false;
    const nextIndex = item.paidCount + 1;
    const nowIso = new Date().toISOString();
    const tx: Transaction = {
      id: uid("tx"),
      kind: "expense",
      amount: item.installmentAmount,
      title: `قسط ${item.title} (${nextIndex}/${item.totalCount})`,
      date: nowIso,
      accountId: item.accountId,
      categoryId: item.categoryId,
      note: item.provider ? `الجهة: ${item.provider}` : item.note,
      refId: item.id,
      previousDueDate: item.nextDueDate,
      createdAt: nowIso,
    };
    setData((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      installments: prev.installments.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              paidCount: nextIndex,
              anchorDay: entry.anchorDay ?? Number(entry.nextDueDate.slice(-2)),
              nextDueDate: advanceDateYmd(entry.nextDueDate, "monthly", entry.anchorDay),
            }
          : entry,
      ),
    }));
    setUndo(tx);
    return true;
  }, []);

  const deleteInstallment = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      installments: prev.installments.filter((item) => item.id !== id),
    }));
  }, []);

  // --- Gold & Currency Assets ---
  const appendHistory = (history: AssetHolding["priceHistory"], price: number) => {
    const day = localDay();
    const list = (history ?? []).filter((p) => p.date !== day);
    return [...list, { date: day, price }].slice(-60);
  };

  const addAsset = useCallback((input: AssetInput) => {
    const qty = Math.abs(input.quantity);
    if (!input.name.trim() || !qty) return;
    const nowIso = new Date().toISOString();
    const price = Math.abs(input.currentPricePerUnit || input.buyPricePerUnit);
    setData((prev) => ({
      ...prev,
      assets: [
        {
          id: uid("ast"),
          name: input.name.trim(),
          kind: input.kind,
          quantity: qty,
          unit: input.unit.trim() || "وحدة",
          buyPricePerUnit: Math.abs(input.buyPricePerUnit),
          currentPricePerUnit: price,
          priceHistory: price > 0 ? [{ date: localDay(), price }] : undefined,
          note: input.note?.trim() || undefined,
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        ...prev.assets,
      ],
    }));
  }, []);

  const updateAsset = useCallback((id: string, input: AssetInput) => {
    const qty = Math.abs(input.quantity);
    if (!qty) return;
    const nowIso = new Date().toISOString();
    const price = Math.abs(input.currentPricePerUnit);
    setData((prev) => ({
      ...prev,
      assets: prev.assets.map((item) =>
        item.id === id
          ? {
              ...item,
              name: input.name.trim() || item.name,
              kind: input.kind,
              quantity: qty,
              unit: input.unit.trim() || item.unit,
              buyPricePerUnit: Math.abs(input.buyPricePerUnit),
              currentPricePerUnit: price,
              priceHistory: price > 0 ? appendHistory(item.priceHistory, price) : item.priceHistory,
              note: input.note?.trim() || undefined,
              updatedAt: nowIso,
            }
          : item,
      ),
    }));
  }, []);

  const updateAssetKindPrice = useCallback((kind: AssetKind, pricePerUnit: number) => {
    const price = Math.abs(pricePerUnit);
    if (!price) return;
    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      assets: prev.assets.map((item) =>
        item.kind === kind
          ? {
              ...item,
              currentPricePerUnit: price,
              priceHistory: appendHistory(item.priceHistory, price),
              updatedAt: nowIso,
            }
          : item,
      ),
    }));
  }, []);

  const applyAssetMarketRates = useCallback((map: Partial<Record<AssetKind, number>>) => {
    let updatedCount = 0;
    const nowIso = new Date().toISOString();
    const nextAssets = dataRef.current.assets.map((item) => {
      const nextPrice = map[item.kind];
      if (!nextPrice || !Number.isFinite(nextPrice) || nextPrice <= 0) return item;
      updatedCount++;
      const rounded = Math.round(nextPrice * 100) / 100;
      return {
        ...item,
        currentPricePerUnit: rounded,
        priceHistory: appendHistory(item.priceHistory, rounded),
        updatedAt: nowIso,
      };
    });
    if (updatedCount > 0) {
      setData((prev) => ({ ...prev, assets: nextAssets }));
    }
    return updatedCount;
  }, [setData]);

  const deleteAsset = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      assets: prev.assets.filter((item) => item.id !== id),
    }));
  }, []);

  // --- Gam3eya (Egyptian Rotating Savings Circles) ---
  const addGam3eya = useCallback((input: Gam3eyaInput) => {
    const share = Math.abs(input.monthlyShare);
    const members = Math.max(2, Math.round(input.totalMembers));
    const turn = Math.min(members, Math.max(1, Math.round(input.myTurn)));
    if (!input.name.trim() || !share || !input.accountId) return;
    setData((prev) => ({
      ...prev,
      gam3eyas: [
        {
          id: uid("gam"),
          name: input.name.trim(),
          monthlyShare: share,
          totalMembers: members,
          myTurn: turn,
          startMonth: input.startMonth,
          paidMonths: [],
          received: false,
          accountId: input.accountId,
          note: input.note?.trim() || undefined,
          createdAt: new Date().toISOString(),
        },
        ...prev.gam3eyas,
      ],
    }));
  }, []);

  const payGam3eyaMonth = useCallback((id: string, month: string) => {
    const item = dataRef.current.gam3eyas.find((g) => g.id === id);
    if (!item || item.paidMonths.includes(month)) return false;
    const nowIso = new Date().toISOString();
    const tx: Transaction = {
      id: uid("tx"),
      kind: "save",
      amount: item.monthlyShare,
      title: `سهم جمعية: ${item.name}`,
      date: nowIso,
      accountId: item.accountId,
      refId: item.id,
      note: month,
      createdAt: nowIso,
    };
    setData((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      gam3eyas: prev.gam3eyas.map((g) =>
        g.id === id ? { ...g, paidMonths: [...g.paidMonths, month].sort() } : g,
      ),
    }));
    setUndo(tx);
    return true;
  }, []);

  const toggleGam3eyaReceived = useCallback((id: string) => {
    const item = dataRef.current.gam3eyas.find((g) => g.id === id);
    if (!item) return;
    const nextReceived = !item.received;
    const nowIso = new Date().toISOString();
    if (nextReceived) {
      const payout = item.monthlyShare * item.totalMembers;
      const tx: Transaction = {
        id: uid("tx"),
        kind: "save_out",
        amount: payout,
        title: `قبض جمعية: ${item.name}`,
        date: nowIso,
        accountId: item.accountId,
        refId: item.id,
        note: `الدور ${item.myTurn}/${item.totalMembers}`,
        createdAt: nowIso,
      };
      setData((prev) => ({
        ...prev,
        transactions: [tx, ...prev.transactions],
        gam3eyas: prev.gam3eyas.map((g) => (g.id === id ? { ...g, received: true } : g)),
      }));
      setUndo(tx);
    } else {
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((tx) => !(tx.refId === id && tx.kind === "save_out")),
        gam3eyas: prev.gam3eyas.map((g) => (g.id === id ? { ...g, received: false } : g)),
      }));
    }
  }, []);

  const deleteGam3eya = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      gam3eyas: prev.gam3eyas.filter((g) => g.id !== id),
      transactions: prev.transactions.filter((tx) => tx.refId !== id),
    }), true);
  }, []);

  const updatePreferences = useCallback((patch: PreferencesInput) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...(patch.cycleStartDay !== undefined ? { cycleStartDay: Math.min(28, Math.max(1, Math.round(patch.cycleStartDay))) } : {}),
        ...(patch.displayUnit !== undefined ? { displayUnit: patch.displayUnit } : {}),
        ...(patch.safetyBuffer !== undefined ? { safetyBuffer: Math.max(0, patch.safetyBuffer) } : {}),
        ...(patch.savingsTargetPct !== undefined ? { savingsTargetPct: Math.min(90, Math.max(0, patch.savingsTargetPct)) } : {}),
      },
    }));
  }, []);

  const setTheme = useCallback((theme: "light" | "dark") => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, theme } }));
  }, []);

  const setPrivacyMode = useCallback((privacyMode: boolean) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, privacyMode } }));
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, privacyMode: !prev.settings.privacyMode },
    }));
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
      settings: {
        ...parsed.settings,
        theme: prev.settings.theme,
        privacyMode: prev.settings.privacyMode,
      },
    }), true);
  }, [setData]);

  const replaceDataDirect = useCallback((next: FinanceData) => {
    setData(() => next, true);
  }, [setData]);

  const resetAll = useCallback(() => {
    setData((prev) => {
      const fresh = createEmptyData();
      return {
        ...fresh,
        settings: {
          ...fresh.settings,
          theme: prev.settings.theme,
          privacyMode: prev.settings.privacyMode,
        },
      };
    }, true);
  }, [setData]);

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
    presets: data.presets,
    recurring: data.recurring,
    installments: data.installments,
    assets: data.assets,
    gam3eyas: data.gam3eyas,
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
    bulkUpdateCategory,
    bulkDeleteTransactions,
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
    addPreset,
    updatePreset,
    deletePreset,
    triggerPreset,
    addRecurring,
    toggleRecurring,
    logRecurringNow,
    deleteRecurring,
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
    setTheme,
    setPrivacyMode,
    togglePrivacyMode,
    exportBackup,
    importBackup,
    replaceDataDirect,
    resetAll,
    syncState,
    lastSyncedAt,
    syncError,
    syncNow,
  };

  return (
    <FinanceContext.Provider value={value}>
      {notice}
      {!blocked && children}
      {!blocked && undo && data.transactions[0] === undo && !removalError(data, undo) && (
        <div role="status" className="transaction-undo" dir="rtl">
          <i className="ri-checkbox-circle-line" aria-hidden="true" />
          <span className="truncate">تم تسجيل {data.settings.privacyMode ? "المعاملة" : undo.title + " · " + formatMoney(undo.amount)}</span>
          <button type="button" onClick={() => {
            if (dataRef.current.transactions[0] === undo) deleteTransaction(undo.id);
            setUndo(null);
          }}>تراجع</button>
          <button type="button" aria-label="إخفاء التنبيه" onClick={() => setUndo(null)}><i className="ri-close-line" /></button>
        </div>
      )}
    </FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) throw new Error("useFinance must be used inside FinanceProvider");
  return context;
}
