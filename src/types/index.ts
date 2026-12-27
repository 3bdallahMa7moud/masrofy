export type AccountType =
  | "cash"
  | "instapay"
  | "vodafone"
  | "wallet"
  | "bank"
  | "custom";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalance: number;
  color: string;
  icon: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  isDefault?: boolean;
}

export type TxKind =
  | "expense"
  | "income"
  | "transfer"
  | "lend"
  | "borrow"
  | "debt_in"
  | "debt_out"
  | "save"
  | "save_out";

export interface Transaction {
  id: string;
  kind: TxKind;
  amount: number;
  title: string;
  date: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note?: string;
  refId?: string;
  countAsExpense?: boolean;
  createdAt: string;
}

export interface Budget {
  total: number | null;
  categories: Record<string, number>;
}

export interface MonthClosure {
  month: string;
  closedAt: string;
  income: number;
  expense: number;
  net: number;
}

export interface DebtPayment {
  id: string;
  amount: number;
  date: string;
  accountId: string;
}

export interface Debt {
  id: string;
  direction: "lent" | "borrowed";
  person: string;
  amount: number;
  date: string;
  dueDate?: string;
  note?: string;
  payments: DebtPayment[];
  createdAt: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  color: string;
  icon: string;
  note?: string;
  createdAt: string;
}

export interface QuickPreset {
  id: string;
  title: string;
  kind: "expense" | "income";
  amount: number;
  categoryId?: string;
  accountId: string;
  icon: string;
  color: string;
}

export type RecurringCadence = "monthly" | "weekly" | "yearly";

export interface RecurringItem {
  id: string;
  title: string;
  kind: "expense" | "income";
  amount: number;
  categoryId?: string;
  accountId: string;
  cadence: RecurringCadence;
  nextDueDate: string;
  active: boolean;
  note?: string;
  lastLoggedAt?: string;
  createdAt: string;
}

export interface Installment {
  id: string;
  title: string;
  provider?: string;
  installmentAmount: number;
  totalCount: number;
  paidCount: number;
  nextDueDate: string;
  accountId: string;
  categoryId?: string;
  note?: string;
  createdAt: string;
}

export type AssetKind = "gold_24" | "gold_21" | "gold_18" | "usd" | "eur" | "sar" | "other";

export interface AssetHolding {
  id: string;
  name: string;
  kind: AssetKind;
  quantity: number;
  unit: string;
  buyPricePerUnit: number;
  currentPricePerUnit: number;
  note?: string;
  updatedAt: string;
  createdAt: string;
}

export interface Settings {
  theme: "light" | "dark";
  privacyMode: boolean;
  lastBackupAt: string | null;
}

export interface FinanceData {
  version: number;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Record<string, Budget>;
  debts: Debt[];
  goals: Goal[];
  presets: QuickPreset[];
  recurring: RecurringItem[];
  installments: Installment[];
  assets: AssetHolding[];
  closures: Record<string, MonthClosure>;
  settings: Settings;
}

export interface TransactionInput {
  kind: "expense" | "income" | "transfer";
  amount: number;
  title: string;
  date: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note?: string;
}
