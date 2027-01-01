import { expect, test } from "vitest";
import { createEmptyData, DATA_VERSION, parseBackup } from "@/lib/storage";
import { computeBalances, computeNetWorth, gam3eyasNetBalance } from "@/lib/selectors";
import {
  compute90DayForecast,
  computeInstallmentPayoffTimeline,
  computeSafeToSpend,
  computeSankeyFlow,
  detectDuplicateIds,
  getCycleRange,
  parseEgyptianSms,
  parseNaturalEntry,
} from "@/lib/insights";

test("storage v4 accepts legacy v3 backups and validates gam3eyas", () => {
  const legacy = { ...createEmptyData(), version: 3 };
  delete (legacy as Partial<typeof legacy>).gam3eyas;
  const parsed = parseBackup(JSON.stringify(legacy));
  expect(parsed.version).toBe(DATA_VERSION);
  expect(parsed.gam3eyas).toEqual([]);
  expect(parsed.settings.cycleStartDay).toBe(1);

  const valid = createEmptyData();
  valid.gam3eyas.push({
    id: "gam-1",
    name: "جمعية الشغل",
    monthlyShare: 1000,
    totalMembers: 6,
    myTurn: 4,
    startMonth: "2027-01",
    paidMonths: ["2027-01", "2027-02"],
    received: false,
    accountId: "acc-cash",
    createdAt: "2027-01-01T00:00:00Z",
  });
  expect(parseBackup(JSON.stringify(valid)).gam3eyas).toHaveLength(1);
});

test("gam3eya net worth stays honest before and after payout", () => {
  const data = createEmptyData();
  data.accounts[0].openingBalance = 10000;
  data.gam3eyas.push({
    id: "g1",
    name: "جمعية",
    monthlyShare: 1000,
    totalMembers: 5,
    myTurn: 3,
    startMonth: "2027-01",
    paidMonths: ["2027-01", "2027-02"],
    received: false,
    accountId: "acc-cash",
    createdAt: "2027-01-01T00:00:00Z",
  });
  // Before payout: paid 2000 into gam3eya -> asset +2000
  expect(gam3eyasNetBalance(data.gam3eyas)).toBe(2000);
  data.transactions.push({
    id: "t1", kind: "save", amount: 2000, title: "أسهم", accountId: "acc-cash", refId: "g1",
    date: "2027-01-01T12:00:00Z", createdAt: "2027-01-01T12:00:00Z",
  });
  expect(computeNetWorth(data)).toBe(10000);

  // After payout of 5000: owe 3 remaining shares -> -3000
  data.gam3eyas[0].received = true;
  data.transactions.push({
    id: "t2", kind: "save_out", amount: 5000, title: "قبض", accountId: "acc-cash", refId: "g1",
    date: "2027-03-01T12:00:00Z", createdAt: "2027-03-01T12:00:00Z",
  });
  expect(gam3eyasNetBalance(data.gam3eyas)).toBe(-3000);
  expect(computeNetWorth(data)).toBe(10000);
});

test("Egyptian natural-language entry parser extracts amount, account, category, kind, and relative date", () => {
  const data = createEmptyData();
  data.accounts.push({ id: "vf", name: "فودافون كاش", type: "vodafone", openingBalance: 0, color: "#C94F5A", icon: "ri-smartphone-line" });

  const uber = parseNaturalEntry("٣٥٠ اوبر فودافون كاش امبارح", data.accounts, data.categories, []);
  expect(uber).not.toBeNull();
  expect(uber!.amount).toBe(350);
  expect(uber!.kind).toBe("expense");
  expect(uber!.accountId).toBe("vf");
  expect(uber!.categoryId).toBe("transport");
  expect(uber!.dateLabel).toBe("أمس");

  const income = parseNaturalEntry("قبضت 25000 راتب انستاباي", data.accounts, data.categories, []);
  expect(income).not.toBeNull();
  expect(income!.kind).toBe("income");
  expect(income!.amount).toBe(25000);
  expect(income!.accountId).toBe("acc-instapay");
});

test("Egyptian SMS parser handles Vodafone Cash and InstaPay notifications", () => {
  const data = createEmptyData();
  data.accounts.push({ id: "vf", name: "فودافون كاش", type: "vodafone", openingBalance: 0, color: "#C94F5A", icon: "ri-smartphone-line" });

  const vf = parseEgyptianSms("تم دفع مبلغ 450.00 ج.م لدى سوبرماركت من محفظة فودافون كاش", data.accounts, data.categories, []);
  expect(vf).not.toBeNull();
  expect(vf!.amount).toBe(450);
  expect(vf!.kind).toBe("expense");
  expect(vf!.accountId).toBe("vf");

  const ipn = parseEgyptianSms("تم استلام تحويل بمبلغ 5000 EGP عبر InstaPay من Ahmed", data.accounts, data.categories, []);
  expect(ipn).not.toBeNull();
  expect(ipn!.amount).toBe(5000);
  expect(ipn!.kind).toBe("income");
  expect(ipn!.accountId).toBe("acc-instapay");
});

test("cycle range, safe-to-spend, forecast, sankey, duplicates, and payoff timeline behave deterministically", () => {
  const cycle = getCycleRange("2027-02", 25);
  expect(cycle.isCustom).toBe(true);
  expect(cycle.startYmd).toBe("2027-01-25");
  expect(cycle.endYmd).toBe("2027-02-24");

  const data = createEmptyData();
  data.accounts[0].openingBalance = 20000;
  data.settings.safetyBuffer = 5000;
  data.transactions.push(
    { id: "d1", kind: "expense", amount: 250, title: "قهوة", accountId: "acc-cash", categoryId: "food", date: "2027-01-01T10:00:00Z", createdAt: "2027-01-01T10:00:00Z" },
    { id: "d2", kind: "expense", amount: 250, title: "قهوة", accountId: "acc-cash", categoryId: "food", date: "2027-01-01T18:00:00Z", createdAt: "2027-01-01T18:00:00Z" },
    { id: "inc", kind: "income", amount: 15000, title: "راتب", accountId: "acc-cash", date: "2027-01-01T08:00:00Z", createdAt: "2027-01-01T08:00:00Z" },
  );
  data.installments.push({
    id: "i1", title: "موبايل", installmentAmount: 1500, totalCount: 6, paidCount: 2,
    nextDueDate: "2027-01-15", accountId: "acc-cash", createdAt: "2027-01-01T00:00:00Z",
  });

  const dups = detectDuplicateIds(data.transactions);
  expect(dups.has("d1")).toBe(true);
  expect(dups.has("d2")).toBe(true);

  const balances = computeBalances(data.accounts, data.transactions);
  const safe = computeSafeToSpend(data, balances, "2027-01");
  expect(safe.dailySafe).toBeGreaterThan(0);

  const base = compute90DayForecast(data, balances, 0);
  const sim = compute90DayForecast(data, balances, -10000);
  expect(sim.endingBalance).toBe(base.endingBalance - 10000);

  const sankey = computeSankeyFlow(data, "2027-01");
  expect(sankey.totalIn).toBe(15000);
  expect(sankey.targets.length).toBeGreaterThan(0);

  const payoff = computeInstallmentPayoffTimeline(data.installments);
  expect(payoff.plans).toHaveLength(1);
  expect(payoff.monthlyFreedAtEnd).toBe(1500);
  expect(payoff.debtFreeMonth).not.toBeNull();
});

test("3-way vault merge keeps unique records from both devices and resolves edits by timestamp", () => {
  const local = createEmptyData();
  const remote = createEmptyData();
  local.transactions.push(
    { id: "only-local", kind: "expense", amount: 50, title: "محلي", accountId: "acc-cash", date: "2027-01-03T10:00:00Z", createdAt: "2027-01-03T10:00:00Z" },
    { id: "shared", kind: "expense", amount: 200, title: "قديم", accountId: "acc-cash", date: "2027-01-02T10:00:00Z", createdAt: "2027-01-02T10:00:00Z" },
  );
  remote.transactions.push(
    { id: "only-remote", kind: "income", amount: 1000, title: "سحابي", accountId: "acc-cash", date: "2027-01-04T10:00:00Z", createdAt: "2027-01-04T10:00:00Z" },
    { id: "shared", kind: "expense", amount: 220, title: "معدّل أحدث", accountId: "acc-cash", date: "2027-01-02T10:00:00Z", createdAt: "2027-01-05T10:00:00Z" },
  );

  // Import lazily to keep test clean
  return Promise.all([import("@/lib/merge"), import("@/lib/insights")]).then(([{ computeVaultDiff, mergeVaultData }, { cycleStats }]) => {
    const diff = computeVaultDiff(local, remote);
    expect(diff.totalLocalOnly).toBe(1);
    expect(diff.totalRemoteOnly).toBe(1);
    expect(diff.totalChanged).toBe(1);

    const merged = mergeVaultData(local, remote);
    expect(merged.transactions).toHaveLength(3);
    expect(merged.transactions.find((t) => t.id === "shared")?.title).toBe("معدّل أحدث");

    const cs = cycleStats(merged.transactions, "2027-01", 25);
    expect(cs.cycle.isCustom).toBe(true);
    expect(cs.expense).toBe(270);
  });
});

test("priceHistory validates and preserves asset trend entries", () => {
  const data = createEmptyData();
  data.assets.push({
    id: "a1",
    name: "ذهب 21",
    kind: "gold_21",
    quantity: 5,
    unit: "جرام",
    buyPricePerUnit: 3500,
    currentPricePerUnit: 3900,
    priceHistory: [
      { date: "2026-11-01", price: 3500 },
      { date: "2026-12-01", price: 3750 },
      { date: "2027-01-01", price: 3900 },
    ],
    updatedAt: "2027-01-01T00:00:00Z",
    createdAt: "2026-11-01T00:00:00Z",
  });
  const parsed = parseBackup(JSON.stringify(data));
  expect(parsed.assets[0].priceHistory).toHaveLength(3);
});

test("smart budget suggestion, goal predictor, whatsapp summary, health score, and weekday analysis work cleanly", async () => {
  const {
    suggestSmartBudget,
    predictGoalCompletion,
    formatDebtWhatsAppSummary,
    computeFinancialHealthScore,
    computeWeekdaySpending,
  } = await import("@/lib/insights");

  const data = createEmptyData();
  data.accounts[0].openingBalance = 30000;
  data.transactions.push(
    { id: "m1", kind: "expense", amount: 1200, title: "أكل", accountId: "acc-cash", categoryId: "food", date: "2026-11-10T12:00:00Z", createdAt: "2026-11-10T12:00:00Z" },
    { id: "m2", kind: "expense", amount: 1400, title: "أكل", accountId: "acc-cash", categoryId: "food", date: "2026-12-10T12:00:00Z", createdAt: "2026-12-10T12:00:00Z" },
    { id: "inc", kind: "income", amount: 20000, title: "راتب", accountId: "acc-cash", date: "2027-01-01T10:00:00Z", createdAt: "2027-01-01T10:00:00Z" },
    { id: "cur", kind: "expense", amount: 800, title: "أكل", accountId: "acc-cash", categoryId: "food", date: "2027-01-01T15:00:00Z", createdAt: "2027-01-01T15:00:00Z" },
    { id: "gdep", kind: "save", amount: 2000, title: "إيداع", accountId: "acc-cash", refId: "goal-1", date: "2026-12-15T10:00:00Z", createdAt: "2026-12-15T10:00:00Z" },
  );

  const suggested = suggestSmartBudget(data.transactions, data.categories, "2027-01");
  expect(suggested.monthsUsed).toBe(2);
  expect(suggested.categories.food).toBe(1300);

  const pred = predictGoalCompletion({ id: "goal-1", target: 10000, saved: 4000, createdAt: "2026-12-01T00:00:00Z" }, data.transactions);
  expect(pred.monthsLeft).toBeGreaterThan(0);
  expect(pred.expectedLabel).toBeTruthy();

  const wa = formatDebtWhatsAppSummary({ direction: "lent", person: "أحمد", amount: 2000, dueDate: "2027-02-01" }, 500, 1500);
  expect(wa).toContain("أحمد");
  expect(wa).toContain("1,500");

  const balances = computeBalances(data.accounts, data.transactions);
  const health = computeFinancialHealthScore(data, balances, "2027-01");
  expect(health.score).toBeGreaterThanOrEqual(0);
  expect(health.score).toBeLessThanOrEqual(100);
  expect(health.pillars).toHaveLength(4);

  const weekdays = computeWeekdaySpending(data.transactions, "2027-01");
  expect(weekdays).toHaveLength(7);
  expect(weekdays.filter((w) => w.isWeekend)).toHaveLength(2);
  expect(weekdays.reduce((s, w) => s + w.amount, 0)).toBe(800);
});
