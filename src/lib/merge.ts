import type { FinanceData } from "@/types";
import { DATA_VERSION } from "@/lib/storage";

export interface CollectionDiff {
  key: keyof Pick<
    FinanceData,
    "accounts" | "categories" | "transactions" | "presets" | "recurring" | "installments" | "assets" | "gam3eyas" | "goals" | "debts"
  >;
  label: string;
  localOnly: number;
  remoteOnly: number;
  changed: number;
}

export interface VaultDiff {
  collections: CollectionDiff[];
  totalLocalOnly: number;
  totalRemoteOnly: number;
  totalChanged: number;
}

const TRACKED: { key: CollectionDiff["key"]; label: string }[] = [
  { key: "transactions", label: "المعاملات" },
  { key: "accounts", label: "الحسابات" },
  { key: "categories", label: "التصنيفات" },
  { key: "debts", label: "الديون" },
  { key: "goals", label: "الأهداف" },
  { key: "installments", label: "الأقساط" },
  { key: "recurring", label: "المتكررة" },
  { key: "assets", label: "الأصول" },
  { key: "gam3eyas", label: "الجمعيات" },
  { key: "presets", label: "القوالب" },
];

type Identified = { id: string; updatedAt?: string; createdAt?: string };

function recTimestamp(item: Identified): number {
  const iso = item.updatedAt || item.createdAt;
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : 0;
}

function stableJson(val: unknown): string {
  return JSON.stringify(val);
}

export function computeVaultDiff(local: FinanceData, remote: FinanceData): VaultDiff {
  const collections: CollectionDiff[] = [];
  let totalLocalOnly = 0;
  let totalRemoteOnly = 0;
  let totalChanged = 0;

  for (const { key, label } of TRACKED) {
    const lMap = new Map<string, Identified>((local[key] as Identified[]).map((x) => [x.id, x]));
    const rMap = new Map<string, Identified>((remote[key] as Identified[]).map((x) => [x.id, x]));
    let localOnly = 0;
    let remoteOnly = 0;
    let changed = 0;

    for (const [id, lItem] of lMap) {
      const rItem = rMap.get(id);
      if (!rItem) localOnly++;
      else if (stableJson(lItem) !== stableJson(rItem)) changed++;
    }
    for (const id of rMap.keys()) {
      if (!lMap.has(id)) remoteOnly++;
    }

    totalLocalOnly += localOnly;
    totalRemoteOnly += remoteOnly;
    totalChanged += changed;
    if (localOnly || remoteOnly || changed) {
      collections.push({ key, label, localOnly, remoteOnly, changed });
    }
  }

  return { collections, totalLocalOnly, totalRemoteOnly, totalChanged };
}

function mergeList<T extends Identified>(localList: T[], remoteList: T[], preferLocalOnTie = true): T[] {
  const map = new Map<string, T>();
  for (const rItem of remoteList) map.set(rItem.id, rItem);
  for (const lItem of localList) {
    const rItem = map.get(lItem.id);
    if (!rItem) {
      map.set(lItem.id, lItem);
      continue;
    }
    if (stableJson(lItem) === stableJson(rItem)) continue;
    const lt = recTimestamp(lItem);
    const rt = recTimestamp(rItem);
    if (lt > rt || (lt === rt && preferLocalOnTie)) {
      map.set(lItem.id, lItem);
    }
  }
  return Array.from(map.values());
}

/**
 * Deterministic 3-way-style union merge combining records from both local and cloud vaults.
 * Keeps every unique ID from either device; for edits to the same ID, chooses the newer timestamp.
 * Sorts transactions newest-first to preserve ledger invariants.
 */
export function mergeVaultData(local: FinanceData, remote: FinanceData): FinanceData {
  const transactions = mergeList(local.transactions, remote.transactions).sort(
    (a, b) => Date.parse(b.date) - Date.parse(a.date),
  );

  // Budgets: union months, merging per-category keys with local precedence on collision
  const budgetMonths = new Set([...Object.keys(remote.budgets), ...Object.keys(local.budgets)]);
  const budgets: FinanceData["budgets"] = {};
  for (const month of budgetMonths) {
    const r = remote.budgets[month];
    const l = local.budgets[month];
    budgets[month] = {
      total: l?.total ?? r?.total ?? null,
      categories: { ...(r?.categories ?? {}), ...(l?.categories ?? {}) },
    };
  }

  // Closures: union closed months, keeping latest closedAt timestamp
  const closureMonths = new Set([...Object.keys(remote.closures), ...Object.keys(local.closures)]);
  const closures: FinanceData["closures"] = {};
  for (const month of closureMonths) {
    const r = remote.closures[month];
    const l = local.closures[month];
    if (l && r) closures[month] = Date.parse(l.closedAt) >= Date.parse(r.closedAt) ? l : r;
    else closures[month] = l ?? r;
  }

  return {
    version: DATA_VERSION,
    accounts: mergeList(local.accounts, remote.accounts),
    categories: mergeList(local.categories, remote.categories),
    transactions,
    budgets,
    debts: mergeList(local.debts, remote.debts),
    goals: mergeList(local.goals, remote.goals),
    presets: mergeList(local.presets, remote.presets),
    recurring: mergeList(local.recurring, remote.recurring),
    installments: mergeList(local.installments, remote.installments),
    assets: mergeList(local.assets, remote.assets),
    gam3eyas: mergeList(local.gam3eyas, remote.gam3eyas),
    closures,
    settings: {
      ...remote.settings,
      ...local.settings,
    },
  };
}
