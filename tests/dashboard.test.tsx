// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import AccountsPage from "@/pages/accounts/page";
import Dashboard from "@/pages/dashboard/page";
import TransactionsPage from "@/pages/transactions/page";
import { createEmptyData, STORAGE_KEY } from "@/lib/storage";
import { computeBalances, computeNetWorth } from "@/lib/selectors";
import type { FinanceData } from "@/types";

let data: FinanceData;
const openQuickAdd = vi.fn();
const addAccount = vi.fn();
vi.mock("@/context/FinanceContext", () => ({
  useFinance: () => ({
    ...data, data, addAccount, netWorth: computeNetWorth(data), balances: computeBalances(data.accounts, data.transactions),
  }),
}));
vi.mock("@/components/transaction/QuickAddProvider", () => ({ useQuickAdd: () => ({ openQuickAdd }) }));
// jsdom has no element layout. Chart rendering is checked in the browser.
vi.mock("recharts", async importOriginal => ({
  ...await importOriginal<typeof import("recharts")>(),
  ResponsiveContainer: () => null,
}));

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  data = createEmptyData();
  data.transactions = ["2026-01", "2026-02"].map((month, i) => ({
    id: "item" + i, title: "demo-" + month, amount: i ? 230 : 150, accountId: data.accounts[0].id,
    date: month + "-10T12:00:00", createdAt: month + "-10T12:00:00", kind: "expense", categoryId: "food",
  }));
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function mount(url = "/?month=2026-01") {
  act(() => root.render(
    <MemoryRouter initialEntries={[url]}>
      {url === "/accounts" ? <AccountsPage/> : url.startsWith("/transactions") ? <TransactionsPage/> : <Dashboard/>}
    </MemoryRouter>,
  ));
}

function click(label: string) {
  const btn = Array.from(document.querySelectorAll("button")).find(el =>
    el.getAttribute("aria-label") === label || el.textContent?.trim() === label);
  expect(btn, label).toBeDefined();
  act(() => btn!.click());
}

test("monthly filters affect recent activity and deep links but not current balances", () => {
  mount();
  const list = () => document.querySelector(".recent-list")!.textContent;
  const current = () => document.querySelector(".worth-card .amount")!.textContent;
  expect(list()).toContain("demo-2026-01");
  expect(list()).not.toContain("demo-2026-02");
  expect(current()).toContain("-380");
  click("الشهر التالي");
  expect(list()).toContain("demo-2026-02");
  expect(list()).not.toContain("demo-2026-01");
  expect(current()).toContain("-380");
  for (const path of ["budgets", "reports", "transactions"]) {
    expect(document.querySelector('a[href="/' + path + '?month=2026-02"]')).toBeTruthy();
  }
});

test("all three balance actions open the intended quick-add form", () => {
  mount();
  click("إضافة مصروف");
  click("إضافة دخل");
  click("تحويل");
  expect(openQuickAdd.mock.calls).toEqual([["expense"], ["income"], ["transfer"]]);
});

test("reordering and hiding dashboard sections only stores layout preferences", () => {
  const original = JSON.stringify(data);
  localStorage.setItem(STORAGE_KEY, original);
  mount();
  click("تخصيص لوحة التحكم");
  click("رفع الرسوم البيانية");
  act(() => document.querySelector<HTMLInputElement>('[role="dialog"] input[type="checkbox"]')!.click());
  click("حفظ الترتيب");
  expect(document.querySelector(".charts-row")).toBeNull();
  expect(document.querySelector(".metric-grid")).toBeTruthy();
  expect(localStorage.getItem(STORAGE_KEY)).toEqual(original);
  expect(JSON.stringify(data)).toEqual(original);
  act(() => root.render(null));
  mount();
  expect(document.querySelector(".charts-row")).toBeNull();
  click("تخصيص لوحة التحكم");
  click("الترتيب الأصلي");
  click("حفظ الترتيب");
  expect(document.querySelector(".charts-row")).toBeTruthy();
});

test("transaction list opens on requested month and filters can be cleared", () => {
  mount("/transactions?month=2026-02");
  expect(document.querySelectorAll(".tx-row")).toHaveLength(1);
  expect(document.querySelector(".tx-row")?.textContent).toContain("demo-2026-02");
  click("إعادة ضبط الفلاتر");
  expect(document.querySelectorAll(".tx-row")).toHaveLength(2);
});

test("an individual result from search opens the correct transaction", () => {
  mount("/transactions?tx=item0");
  expect(document.querySelectorAll(".tx-row")).toHaveLength(1);
  expect(document.querySelector(".tx-row")?.textContent).toContain("demo-2026-01");
  click("عرض كل المعاملات");
  expect(document.querySelectorAll(".tx-row")).toHaveLength(2);
});

function enter(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("a wallet accepts a personal name and an Arabic opening balance without changing other accounts", () => {
  data.accounts.push({ ...data.accounts[0], id: "existing", name: "فودافون كاش", type: "vodafone", openingBalance: 80 });
  const previous = JSON.stringify(data);
  mount("/accounts");
  click("إضافة محفظة");
  const field = (selector: string) => document.querySelector<HTMLInputElement>('[role="dialog"] ' + selector)!;
  expect(field("input").value).toBe("");
  expect(field("select")).toBeNull();
  click("إضافة المحفظة");
  expect(addAccount).not.toHaveBeenCalled();
  enter(field("input"), "مصروف البيت");
  enter(field('input[inputmode="decimal"]'), "١٬٤٥٠٫٥٠");
  click("إضافة المحفظة");
  expect(addAccount).toHaveBeenCalledExactlyOnceWith({
    name: "مصروف البيت", type: "wallet", openingBalance: 1450.5, icon: "ri-wallet-line", color: "#D2604B",
  });
  click("حساب جديد");
  expect(field("select").value).toBe("cash");
  expect(field("input").value).toBe("");
  expect(JSON.stringify(data)).toBe(previous);
});

test("wallet actions open payment, transfer and income for that exact wallet", () => {
  data.accounts.push({ ...data.accounts[0], id: "personal", name: "محفظتي", type: "wallet", openingBalance: 80 });
  mount("/accounts");
  const card = Array.from(document.querySelectorAll(".wallet-card")).find(el => el.textContent?.includes("محفظتي"))!;
  for (const label of ["دفع", "تحويل", "إضافة دخل"]) {
    const button = Array.from(card.querySelectorAll("button")).find(b => b.textContent?.trim() === label)!;
    act(() => button.click());
  }
  expect(openQuickAdd.mock.calls).toEqual([
    ["expense", null, "personal"], ["transfer", null, "personal"], ["income", null, "personal"],
  ]);
});
