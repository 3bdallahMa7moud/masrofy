import type { FinanceData, Transaction, TxKind } from "@/types";
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from "@/data/defaults";

export const STORAGE_KEY = "masrofy.data.v1";
export const DATA_VERSION = 1;

const TX_KINDS: TxKind[] = [
  "expense",
  "income",
  "transfer",
  "lend",
  "borrow",
  "debt_in",
  "debt_out",
  "save",
  "save_out",
];

export function createEmptyData(): FinanceData {
  return {
    version: DATA_VERSION,
    accounts: DEFAULT_ACCOUNTS.map((account) => ({ ...account })),
    categories: DEFAULT_CATEGORIES.map((category) => ({ ...category })),
    transactions: [],
    budgets: {},
    debts: [],
    goals: [],
    closures: {},
    settings: { theme: "light", lastBackupAt: null },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : fallback;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function normalizeTransactions(raw: unknown): Transaction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => isObject(item))
    .map((item, index) => {
      const kind = TX_KINDS.includes(item.kind as TxKind) ? (item.kind as TxKind) : "expense";
      const amount = Math.abs(num(item.amount));
      return {
        id: str(item.id) || `tx-import-${index}`,
        kind,
        amount,
        title: str(item.title, "معاملة"),
        date: str(item.date) || new Date().toISOString(),
        accountId: str(item.accountId),
        toAccountId: item.toAccountId ? str(item.toAccountId) : undefined,
        categoryId: item.categoryId ? str(item.categoryId) : undefined,
        note: item.note ? str(item.note) : undefined,
        refId: item.refId ? str(item.refId) : undefined,
        createdAt: str(item.createdAt) || str(item.date) || new Date().toISOString(),
      };
    })
    .filter((tx) => tx.amount > 0 && tx.accountId);
}

function normalize(raw: Record<string, unknown>): FinanceData {
  const base = createEmptyData();
  const accounts = Array.isArray(raw.accounts)
    ? raw.accounts
        .filter((item) => isObject(item))
        .map((item, index) => ({
          id: str(item.id) || `acc-import-${index}`,
          name: str(item.name, "حساب"),
          type: (str(item.type, "custom") as FinanceData["accounts"][number]["type"]) || "custom",
          openingBalance: num(item.openingBalance),
          color: str(item.color, "#2F7E6A"),
          icon: str(item.icon, "ri-wallet-3-line"),
        }))
    : base.accounts;

  const categories = Array.isArray(raw.categories)
    ? raw.categories
        .filter((item) => isObject(item))
        .map((item, index) => ({
          id: str(item.id) || `cat-import-${index}`,
          name: str(item.name, "تصنيف"),
          icon: str(item.icon, "ri-more-2-line"),
          color: str(item.color, "#8A8F98"),
          isDefault: Boolean(item.isDefault),
        }))
    : base.categories;

  const goals = Array.isArray(raw.goals)
    ? raw.goals.filter(isObject).map((item, index) => ({
        id: str(item.id) || `goal-import-${index}`,
        name: str(item.name, "هدف"),
        target: num(item.target),
        saved: num(item.saved),
        color: str(item.color, "#2F7E6A"),
        icon: str(item.icon, "ri-flag-line"),
        note: item.note ? str(item.note) : undefined,
        createdAt: str(item.createdAt) || new Date().toISOString(),
      }))
    : [];

  const debts = Array.isArray(raw.debts)
    ? raw.debts.filter(isObject).map((item, index) => ({
        id: str(item.id) || `debt-import-${index}`,
        direction: item.direction === "borrowed" ? ("borrowed" as const) : ("lent" as const),
        person: str(item.person, "شخص"),
        amount: num(item.amount),
        date: str(item.date) || new Date().toISOString(),
        dueDate: item.dueDate ? str(item.dueDate) : undefined,
        note: item.note ? str(item.note) : undefined,
        createdAt: str(item.createdAt) || new Date().toISOString(),
        payments: Array.isArray(item.payments)
          ? item.payments.filter(isObject).map((payment, pIndex) => ({
              id: str(payment.id) || `pay-import-${index}-${pIndex}`,
              amount: num(payment.amount),
              date: str(payment.date) || new Date().toISOString(),
              accountId: str(payment.accountId),
            }))
          : [],
      }))
    : [];

  const settingsRaw = isObject(raw.settings) ? raw.settings : {};
  const budgetsRaw = isObject(raw.budgets) ? raw.budgets : {};

  return {
    version: DATA_VERSION,
    accounts: accounts.length ? accounts : base.accounts,
    categories: categories.length ? categories : base.categories,
    transactions: normalizeTransactions(raw.transactions),
    budgets: budgetsRaw as FinanceData["budgets"],
    debts,
    goals,
    closures: isObject(raw.closures) ? (raw.closures as FinanceData["closures"]) : {},
    settings: {
      theme: settingsRaw.theme === "dark" ? "dark" : "light",
      lastBackupAt: settingsRaw.lastBackupAt ? str(settingsRaw.lastBackupAt) : null,
    },
  };
}

export function loadData(): FinanceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyData();
    const parsed = JSON.parse(raw);
    if (!isObject(parsed)) return createEmptyData();
    return normalize(parsed);
  } catch {
    return createEmptyData();
  }
}

export function saveData(data: FinanceData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // التخزين ممتلئ أو غير متاح — يتم تجاهل الخطأ بهدوء
  }
}

export function clearStoredData(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // تجاهل
  }
}

export function parseBackup(text: string): FinanceData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("الملف ليس بصيغة JSON صحيحة.");
  }
  if (!isObject(parsed)) throw new Error("محتوى الملف غير صالح.");
  if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
    throw new Error("النسخة الاحتياطية لا تحتوي على حسابات ومعاملات صالحة.");
  }
  const data = normalize(parsed);
  const invalid = data.transactions.some((tx) => !TX_KINDS.includes(tx.kind));
  if (invalid) throw new Error("توجد معاملات بنوع غير معروف في الملف.");
  return data;
}

export function buildBackupPayload(data: FinanceData): string {
  return JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2);
}