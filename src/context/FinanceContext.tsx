import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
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
  FinanceData,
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
  loadData,
  saveData,
  parseBackup,
  buildBackupPayload,
  normalizeFinanceData,
} from "@/lib/storage";
import { fetchCloudVault, saveCloudVault } from "@/lib/supabase";
import { useAuth } from "@/components/auth/LoginGate";
import { computeBalances, computeNetWorth, monthStats } from "@/lib/selectors";
import { uid } from "@/lib/format";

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
}

interface GoalInput {
  name: string;
  target: number;
  color: string;
  icon: string;
  note?: string;
}

interface PresetInput {
  title: string;
  kind: "expense" | "income";
  amount: number;
  categoryId?: string;
  accountId: string;
  icon: string;
  color: string;
}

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

function advanceDateYmd(ymd: string, cadence: RecurringCadence): string {
  const parts = ymd.split("-").map(Number);
  const base =
    parts.length === 3 && parts.every(Number.isFinite)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  if (cadence === "weekly") base.setDate(base.getDate() + 7);
  else if (cadence === "yearly") base.setFullYear(base.getFullYear() + 1);
  else base.setMonth(base.getMonth() + 1);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
  addPreset: (input: PresetInput) => void;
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
  deleteAsset: (id: string) => void;
  setTheme: (theme: "light" | "dark") => void;
  setPrivacyMode: (enabled: boolean) => void;
  togglePrivacyMode: () => void;
  exportBackup: () => string;
  importBackup: (text: string) => void;
  resetAll: () => void;
  syncState: CloudSyncState;
  lastSyncedAt: string | null;
  syncError: string | null;
  syncNow: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const emptyBudget: Budget = { total: null, categories: {} };

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { userId, isCloudAuth } = useAuth();
  const [data, setData] = useState<FinanceData>(() => loadData());
  const [syncState, setSyncState] = useState<CloudSyncState>(isCloudAuth ? "loading" : "local");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const hydratedRef = useRef(!isCloudAuth);
  const skipNextPushRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Save to localStorage cache on every change
  useEffect(() => {
    saveData(data);
  }, [data]);

  // Initial load from Supabase when authenticated
  useEffect(() => {
    if (!isCloudAuth || !userId) {
      hydratedRef.current = true;
      setSyncState("local");
      return undefined;
    }

    let cancelled = false;
    hydratedRef.current = false;
    setSyncState("loading");
    setSyncError(null);

    fetchCloudVault(userId)
      .then(async (record) => {
        if (cancelled) return;
        if (record && record.data && typeof record.data === "object" && Array.isArray((record.data as Record<string, unknown>).accounts)) {
          const normalized = normalizeFinanceData(record.data);
          skipNextPushRef.current = true;
          setData(normalized);
          setLastSyncedAt(record.updated_at);
          setSyncState("synced");
          hydratedRef.current = true;
        } else {
          // First time using Supabase: push current local data to cloud
          const updatedAt = await saveCloudVault(userId, dataRef.current);
          if (cancelled) return;
          setLastSyncedAt(updatedAt);
          setSyncState("synced");
          hydratedRef.current = true;
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setSyncError(err instanceof Error ? err.message : "تعذر الاتصال بـ Supabase");
        setSyncState("error");
        hydratedRef.current = true;
      });

    return () => {
      cancelled = true;
    };
  }, [isCloudAuth, userId]);

  // Debounced auto-sync to Supabase on every data change
  useEffect(() => {
    if (!isCloudAuth || !userId || !hydratedRef.current) return undefined;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return undefined;
    }

    setSyncState("syncing");
    const timer = window.setTimeout(() => {
      saveCloudVault(userId, data)
        .then((updatedAt) => {
          setLastSyncedAt(updatedAt);
          setSyncError(null);
          setSyncState("synced");
        })
        .catch((err) => {
          setSyncError(err instanceof Error ? err.message : "تعذر الحفظ السحابي");
          setSyncState("error");
        });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [data, isCloudAuth, userId]);

  const syncNow = useCallback(async () => {
    if (!isCloudAuth || !userId) return;
    setSyncState("syncing");
    setSyncError(null);
    try {
      const updatedAt = await saveCloudVault(userId, dataRef.current);
      setLastSyncedAt(updatedAt);
      setSyncState("synced");
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "تعذر المزامنة");
      setSyncState("error");
    }
  }, [isCloudAuth, userId]);

  // Auto-retry sync when connection comes back online
  useEffect(() => {
    if (!isCloudAuth || !userId) return undefined;
    const handleOnline = () => {
      void syncNow();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [isCloudAuth, userId, syncNow]);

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
    setData((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((account) => account.id !== id),
      transactions: prev.transactions.filter((tx) => tx.accountId !== id && tx.toAccountId !== id),
      debts: prev.debts.map((debt) => ({
        ...debt,
        payments: debt.payments.filter((payment) => payment.accountId !== id),
      })),
      presets: prev.presets.filter((preset) => preset.accountId !== id),
      recurring: prev.recurring.filter((item) => item.accountId !== id),
      installments: prev.installments.filter((item) => item.accountId !== id),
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

  // --- Quick Presets ---
  const addPreset = useCallback((input: PresetInput) => {
    const amount = Math.abs(input.amount);
    if (!input.title.trim() || !amount || !input.accountId) return;
    setData((prev) => ({
      ...prev,
      presets: [
        ...prev.presets,
        {
          id: uid("pre"),
          title: input.title.trim(),
          kind: input.kind,
          amount,
          categoryId: input.categoryId || undefined,
          accountId: input.accountId,
          icon: input.icon || "ri-flashlight-line",
          color: input.color || "#2F7E6A",
        },
      ],
    }));
  }, []);

  const deletePreset = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      presets: prev.presets.filter((item) => item.id !== id),
    }));
  }, []);

  const triggerPreset = useCallback((id: string) => {
    let ok = false;
    setData((prev) => {
      const preset = prev.presets.find((item) => item.id === id);
      if (!preset) return prev;
      ok = true;
      const tx: Transaction = {
        id: uid("tx"),
        kind: preset.kind,
        amount: preset.amount,
        title: preset.title,
        date: new Date().toISOString(),
        accountId: preset.accountId,
        categoryId: preset.categoryId,
        createdAt: new Date().toISOString(),
      };
      return { ...prev, transactions: [tx, ...prev.transactions] };
    });
    return ok;
  }, []);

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
          nextDueDate: input.nextDueDate || new Date().toISOString().slice(0, 10),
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
    let ok = false;
    setData((prev) => {
      const item = prev.recurring.find((entry) => entry.id === id);
      if (!item) return prev;
      ok = true;
      const nowIso = new Date().toISOString();
      const tx: Transaction = {
        id: uid("tx"),
        kind: item.kind,
        amount: item.amount,
        title: item.title,
        date: nowIso,
        accountId: item.accountId,
        categoryId: item.categoryId,
        note: item.note || "معاملة متكررة",
        refId: item.id,
        createdAt: nowIso,
      };
      return {
        ...prev,
        transactions: [tx, ...prev.transactions],
        recurring: prev.recurring.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                nextDueDate: advanceDateYmd(entry.nextDueDate, entry.cadence),
                lastLoggedAt: nowIso,
              }
            : entry,
        ),
      };
    });
    return ok;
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
          nextDueDate: input.nextDueDate || new Date().toISOString().slice(0, 10),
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
    let ok = false;
    setData((prev) => {
      const item = prev.installments.find((entry) => entry.id === id);
      if (!item || item.paidCount >= item.totalCount) return prev;
      ok = true;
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
        createdAt: nowIso,
      };
      return {
        ...prev,
        transactions: [tx, ...prev.transactions],
        installments: prev.installments.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                paidCount: nextIndex,
                nextDueDate: advanceDateYmd(entry.nextDueDate, "monthly"),
              }
            : entry,
        ),
      };
    });
    return ok;
  }, []);

  const deleteInstallment = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      installments: prev.installments.filter((item) => item.id !== id),
    }));
  }, []);

  // --- Gold & Currency Assets ---
  const addAsset = useCallback((input: AssetInput) => {
    const qty = Math.abs(input.quantity);
    if (!input.name.trim() || !qty) return;
    const nowIso = new Date().toISOString();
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
          currentPricePerUnit: Math.abs(input.currentPricePerUnit || input.buyPricePerUnit),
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
              currentPricePerUnit: Math.abs(input.currentPricePerUnit),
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
        item.kind === kind ? { ...item, currentPricePerUnit: price, updatedAt: nowIso } : item,
      ),
    }));
  }, []);

  const deleteAsset = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      assets: prev.assets.filter((item) => item.id !== id),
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
    }));
  }, []);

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
    presets: data.presets,
    recurring: data.recurring,
    installments: data.installments,
    assets: data.assets,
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
    addPreset,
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
    deleteAsset,
    setTheme,
    setPrivacyMode,
    togglePrivacyMode,
    exportBackup,
    importBackup,
    resetAll,
    syncState,
    lastSyncedAt,
    syncError,
    syncNow,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) throw new Error("useFinance must be used inside FinanceProvider");
  return context;
}
