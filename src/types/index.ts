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

export interface ExpensePart {
  categoryId: string;
  amount: number;
}

export interface Transaction {
  splits?: ExpensePart[];
  receipts?: string[];
  receiptIds?: string[];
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
  previousDueDate?: string;
  previousLoggedAt?: string;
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

export interface QuickPreset extends Omit<TransactionInput, "date" | "receipts"> {
  id: string;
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
  anchorDay?: number;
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
  anchorDay?: number;
  accountId: string;
  categoryId?: string;
  note?: string;
  createdAt: string;
}

export type AssetKind = "gold_24" | "gold_21" | "gold_18" | "usd" | "eur" | "sar" | "other";

export interface PricePoint {
  date: string; // YYYY-MM-DD
  price: number;
}

export interface AssetHolding {
  id: string;
  name: string;
  kind: AssetKind;
  quantity: number;
  unit: string;
  buyPricePerUnit: number;
  currentPricePerUnit: number;
  priceHistory?: PricePoint[];
  note?: string;
  updatedAt: string;
  createdAt: string;
}

export type DisplayUnit = "EGP" | "USD" | "GOLD21";

export interface Gam3eya {
  id: string;
  name: string;
  monthlyShare: number;
  totalMembers: number;
  myTurn: number;
  startMonth: string; // YYYY-MM
  paidMonths: string[]; // YYYY-MM entries paid
  received: boolean;
  accountId: string;
  note?: string;
  createdAt: string;
}

export interface Settings {
  theme: "light" | "dark";
  privacyMode: boolean;
  lastBackupAt: string | null;
  cycleStartDay?: number;
  displayUnit?: DisplayUnit;
  safetyBuffer?: number;
  savingsTargetPct?: number;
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
  gam3eyas: Gam3eya[];
  closures: Record<string, MonthClosure>;
  settings: Settings;
}

export interface TransactionInput {
  splits?: ExpensePart[];
  receipts?: string[];
  receiptIds?: string[];
  kind: "expense" | "income" | "transfer";
  amount: number;
  title: string;
  date: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note?: string;
}
