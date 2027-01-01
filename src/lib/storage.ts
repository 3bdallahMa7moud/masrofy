import { validSplits } from "@/lib/transactionTools";
import { validReceipts } from "@/lib/receipts";
import type {
  AssetHolding,
  AssetKind,
  DisplayUnit,
  FinanceData,
  Gam3eya,
  Installment,
  QuickPreset,
  RecurringCadence,
  RecurringItem,
  Transaction,
  TxKind,
} from "@/types";
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from "@/data/defaults";

export const STORAGE_KEY = "masrofy.data.v1";
export const DATA_VERSION = 4;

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

const CADENCES: RecurringCadence[] = ["monthly", "weekly", "yearly"];
const ASSET_KINDS: AssetKind[] = ["gold_24", "gold_21", "gold_18", "usd", "eur", "sar", "other"];
const DISPLAY_UNITS: DisplayUnit[] = ["EGP", "USD", "GOLD21"];

export function createEmptyData(): FinanceData {
  return {
    version: DATA_VERSION,
    accounts: DEFAULT_ACCOUNTS.map((account) => ({ ...account })),
    categories: DEFAULT_CATEGORIES.map((category) => ({ ...category })),
    transactions: [],
    budgets: {},
    debts: [],
    goals: [],
    presets: [],
    recurring: [],
    installments: [],
    assets: [],
    gam3eyas: [],
    closures: {},
    settings: {
      theme: "light",
      privacyMode: false,
      lastBackupAt: null,
      cycleStartDay: 1,
      displayUnit: "EGP",
      safetyBuffer: 0,
      savingsTargetPct: 15,
    },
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

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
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
        splits: item.splits as Transaction["splits"],
        receipts: item.receipts as Transaction["receipts"],
        receiptIds: Array.isArray(item.receiptIds)
          ? item.receiptIds.filter((r): r is string => typeof r === "string" && r.length > 0)
          : undefined,
        previousDueDate: str(item.previousDueDate) || undefined,
        previousLoggedAt: str(item.previousLoggedAt) || undefined,
        refId: item.refId ? str(item.refId) : undefined,
        countAsExpense: typeof item.countAsExpense === "boolean" ? item.countAsExpense : undefined,
        createdAt: str(item.createdAt) || str(item.date) || new Date().toISOString(),
      };
    })
    .filter((tx) => tx.amount > 0 && tx.accountId);
}

function normalizePresets(raw: unknown): QuickPreset[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isObject)
    .map((item, index) => ({
      id: str(item.id) || `preset-import-${index}`,
      title: str(item.title, "قالب"),
      splits: item.splits as QuickPreset["splits"],
      note: str(item.note) || undefined,
      toAccountId: str(item.toAccountId) || undefined,
      kind: item.kind === "transfer" ? ("transfer" as const) : item.kind === "income" ? ("income" as const) : ("expense" as const),
      amount: Math.abs(num(item.amount)),
      categoryId: item.categoryId ? str(item.categoryId) : undefined,
      accountId: str(item.accountId),
      icon: str(item.icon, "ri-flashlight-line"),
      color: str(item.color, "#2F7E6A"),
    }))
    .filter((item) => item.amount > 0 && item.accountId);
}

function normalizeRecurring(raw: unknown): RecurringItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isObject)
    .map((item, index) => ({
      id: str(item.id) || `rec-import-${index}`,
      title: str(item.title, "معاملة متكررة"),
      kind: item.kind === "income" ? ("income" as const) : ("expense" as const),
      amount: Math.abs(num(item.amount)),
      categoryId: item.categoryId ? str(item.categoryId) : undefined,
      accountId: str(item.accountId),
      cadence: CADENCES.includes(item.cadence as RecurringCadence)
        ? (item.cadence as RecurringCadence)
        : "monthly",
      anchorDay: num(item.anchorDay) || undefined,
      nextDueDate: str(item.nextDueDate) || todayYmd(),
      active: item.active !== false,
      note: item.note ? str(item.note) : undefined,
      lastLoggedAt: item.lastLoggedAt ? str(item.lastLoggedAt) : undefined,
      createdAt: str(item.createdAt) || new Date().toISOString(),
    }))
    .filter((item) => item.amount > 0 && item.accountId);
}

function normalizeInstallments(raw: unknown): Installment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isObject)
    .map((item, index) => {
      const totalCount = Math.max(1, Math.round(num(item.totalCount, 1)));
      const paidCount = Math.min(totalCount, Math.max(0, Math.round(num(item.paidCount, 0))));
      return {
        id: str(item.id) || `inst-import-${index}`,
        title: str(item.title, "قسط"),
        provider: item.provider ? str(item.provider) : undefined,
        installmentAmount: Math.abs(num(item.installmentAmount)),
        totalCount,
        paidCount,
        anchorDay: num(item.anchorDay) || undefined,
        nextDueDate: str(item.nextDueDate) || todayYmd(),
        accountId: str(item.accountId),
        categoryId: item.categoryId ? str(item.categoryId) : undefined,
        note: item.note ? str(item.note) : undefined,
        createdAt: str(item.createdAt) || new Date().toISOString(),
      };
    })
    .filter((item) => item.installmentAmount > 0 && item.accountId);
}

function normalizeAssets(raw: unknown): AssetHolding[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isObject)
    .map((item, index) => ({
      id: str(item.id) || `asset-import-${index}`,
      name: str(item.name, "أصل"),
      kind: ASSET_KINDS.includes(item.kind as AssetKind) ? (item.kind as AssetKind) : "other",
      quantity: Math.abs(num(item.quantity)),
      unit: str(item.unit, "وحدة"),
      buyPricePerUnit: Math.abs(num(item.buyPricePerUnit)),
      currentPricePerUnit: Math.abs(num(item.currentPricePerUnit)),
      priceHistory: Array.isArray(item.priceHistory)
        ? item.priceHistory
            .filter((p): p is Record<string, unknown> => isObject(p) && typeof p.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && num(p.price) > 0)
            .map((p) => ({ date: str(p.date), price: num(p.price) }))
            .slice(-60)
        : undefined,
      note: item.note ? str(item.note) : undefined,
      updatedAt: str(item.updatedAt) || new Date().toISOString(),
      createdAt: str(item.createdAt) || new Date().toISOString(),
    }))
    .filter((item) => item.quantity > 0);
}

function normalizeGam3eyas(raw: unknown): Gam3eya[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => isObject(item))
    .map((item, index) => {
      const totalMembers = Math.max(2, Math.round(num(item.totalMembers, 10)));
      const myTurn = Math.min(totalMembers, Math.max(1, Math.round(num(item.myTurn, 1))));
      const paidMonths = Array.isArray(item.paidMonths)
        ? item.paidMonths.filter((m): m is string => typeof m === "string" && /^\d{4}-\d{2}$/.test(m))
        : [];
      return {
        id: str(item.id) || `gam-import-${index}`,
        name: str(item.name, "جمعية"),
        monthlyShare: Math.abs(num(item.monthlyShare)),
        totalMembers,
        myTurn,
        startMonth: /^\d{4}-\d{2}$/.test(str(item.startMonth)) ? str(item.startMonth) : todayYmd().slice(0, 7),
        paidMonths: Array.from(new Set(paidMonths)).sort(),
        received: Boolean(item.received),
        accountId: str(item.accountId),
        note: item.note ? str(item.note) : undefined,
        createdAt: str(item.createdAt) || new Date().toISOString(),
      };
    })
    .filter((item) => item.monthlyShare > 0 && item.accountId);
}

function normalize(raw: Record<string, unknown>): FinanceData {
  const base = createEmptyData();
  const normalizedAccounts = Array.isArray(raw.accounts)
    ? raw.accounts
        .filter((item) => isObject(item))
        .map((item, index) => {
          const id = str(item.id) || `acc-import-${index}`;
          const rawName = str(item.name, "حساب");
          return {
            id,
            name: id === "acc-cash" && rawName === "الكاش" ? "كاش ورقي" : rawName,
            type: (str(item.type, "custom") as FinanceData["accounts"][number]["type"]) || "custom",
            openingBalance: num(item.openingBalance),
            color: str(item.color, "#2F7E6A"),
            icon: str(item.icon, "ri-wallet-3-line"),
          };
        })
    : base.accounts;

  const accounts = normalizedAccounts;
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
    categories,
    transactions: normalizeTransactions(raw.transactions),
    budgets: budgetsRaw as FinanceData["budgets"],
    debts,
    goals,
    presets: normalizePresets(raw.presets),
    recurring: normalizeRecurring(raw.recurring),
    installments: normalizeInstallments(raw.installments),
    assets: normalizeAssets(raw.assets),
    gam3eyas: normalizeGam3eyas(raw.gam3eyas),
    closures: isObject(raw.closures) ? (raw.closures as FinanceData["closures"]) : {},
    settings: {
      theme: settingsRaw.theme === "dark" ? "dark" : "light",
      privacyMode: Boolean(settingsRaw.privacyMode),
      lastBackupAt: settingsRaw.lastBackupAt ? str(settingsRaw.lastBackupAt) : null,
      cycleStartDay: Math.min(28, Math.max(1, Math.round(num(settingsRaw.cycleStartDay, 1)))),
      displayUnit: DISPLAY_UNITS.includes(settingsRaw.displayUnit as DisplayUnit)
        ? (settingsRaw.displayUnit as DisplayUnit)
        : "EGP",
      safetyBuffer: Math.max(0, num(settingsRaw.safetyBuffer, 0)),
      savingsTargetPct: Math.min(90, Math.max(0, num(settingsRaw.savingsTargetPct, 15))),
    },
  };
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
  validateBackup(parsed);
  return normalize(parsed);
}

export function buildBackupPayload(data: FinanceData): string {
  return JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2);
}

function validateBackup(raw: Record<string, unknown>) {
  function check(valid: unknown): asserts valid {
    if (!valid) throw new Error("بيانات غير صالحة أو نسخة غير متوافقة. لم يتم استبدال بياناتك.");
  }
  const money = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
  const positive = (n: unknown): n is number => money(n) && n > 0;
  const ymd = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  const date = (v: unknown) => typeof v === "string" && ymd(v.slice(0, 10)) && Number.isFinite(Date.parse(v));
  check(raw.version === undefined || raw.version === 1 || raw.version === 2 || raw.version === 3 || raw.version === DATA_VERSION);
  const accounts = new Set<string>();
  const categories = new Set<string>();
  for (const field of ["accounts","categories","transactions","presets","recurring","installments","assets","gam3eyas","goals","debts"]) {
    const rows = raw[field] === undefined ? [] : raw[field];
    check(Array.isArray(rows));
    const ids = new Set<string>();
    for (const row of rows) {
      check(isObject(row) && typeof row.id === "string" && row.id && !(row.id in Object.prototype) && !ids.has(row.id));
      ids.add(row.id);
      if (field === "categories") categories.add(row.id);
      if (field === "transactions" || field === "presets") {
        if (row.splits !== undefined)
          check(row.kind === "expense" && !row.categoryId && validSplits(row.splits, Number(row.amount), categories));
        if (row.receipts !== undefined) check(field === "transactions" && validReceipts(row.receipts));
        if (row.receiptIds !== undefined) {
          check(
            field === "transactions" &&
            Array.isArray(row.receiptIds) &&
            row.receiptIds.length <= 3 &&
            row.receiptIds.every((id: unknown) => typeof id === "string" && id.length > 0 && id.length <= 80),
          );
        }
      }
      if (field === "accounts") {
        check(money(row.openingBalance));
        accounts.add(row.id);
      }
      if (["transactions","presets","recurring","installments","gam3eyas"].includes(field)) check(accounts.has(str(row.accountId)));
      if (field === "gam3eyas") {
        check(positive(row.monthlyShare) && Number.isInteger(row.totalMembers) && Number(row.totalMembers) >= 2);
        check(Number.isInteger(row.myTurn) && Number(row.myTurn) >= 1 && Number(row.myTurn) <= Number(row.totalMembers));
        check(typeof row.startMonth === "string" && /^\d{4}-\d{2}$/.test(row.startMonth));
        check(Array.isArray(row.paidMonths) && row.paidMonths.every((m: unknown) => typeof m === "string" && /^\d{4}-\d{2}$/.test(m)));
      }
      if (["transactions","presets","recurring","debts"].includes(field)) check(positive(row.amount));
      if (field === "transactions") {
        check(TX_KINDS.includes(row.kind as TxKind) && date(row.date));
        if (row.kind === "transfer") check(accounts.has(str(row.toAccountId)) && row.accountId !== row.toAccountId);
        if (row.previousDueDate !== undefined) check(ymd(row.previousDueDate));
      }
      if (field === "presets" && row.kind === "transfer") check(accounts.has(str(row.toAccountId)) && row.accountId !== row.toAccountId);
      else if (field === "presets" || field === "recurring") check(row.kind === "income" || row.kind === "expense");
      if (field === "recurring") check(CADENCES.includes(row.cadence as RecurringCadence));
      if (field === "recurring" || field === "installments") {
        check(ymd(row.nextDueDate));
        if (row.anchorDay !== undefined) check(Number.isInteger(row.anchorDay) && positive(row.anchorDay) && Number(row.anchorDay) <= 31);
      }
      if (field === "installments") {
        check(positive(row.installmentAmount) && Number.isInteger(row.totalCount) && positive(row.totalCount));
        check(Number.isInteger(row.paidCount) && Number(row.paidCount) >= 0 && Number(row.paidCount) <= Number(row.totalCount));
      }
      if (field === "goals") check(positive(row.target) && money(row.saved) && row.saved >= 0);
      if (field === "assets") check(positive(row.quantity) && money(row.buyPricePerUnit) && row.buyPricePerUnit >= 0 && money(row.currentPricePerUnit) && row.currentPricePerUnit >= 0 && ASSET_KINDS.includes(row.kind as AssetKind));
      if (field === "debts") {
        check((row.direction === "lent" || row.direction === "borrowed") && Array.isArray(row.payments));
        const paymentIds = new Set<string>();
        let paid = 0;
        for (const p of row.payments) {
          check(isObject(p) && positive(p.amount) && accounts.has(str(p.accountId)) && date(p.date));
          check(typeof p.id === "string" && p.id && !paymentIds.has(p.id));
          paymentIds.add(p.id);
          paid += p.amount;
        }
        check(paid <= Number(row.amount) + 0.001);
      }
    }
  }
  check(accounts.size > 0);
  for (const key of ["budgets","closures","settings"]) check(raw[key] === undefined || isObject(raw[key]));
  for (const b of Object.values(raw.budgets ?? {})) {
    check(isObject(b) && (b.total === null || money(b.total)) && isObject(b.categories) && Object.values(b.categories).every(money));
  }
  for (const c of Object.values(raw.closures ?? {})) {
    check(isObject(c) && date(c.closedAt) && money(c.income) && money(c.expense) && money(c.net));
  }
}
