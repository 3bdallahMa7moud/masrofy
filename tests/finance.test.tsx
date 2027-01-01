// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { webcrypto } from "node:crypto";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { FinanceProvider, useFinance } from "@/context/FinanceContext";
import { createEmptyData, parseBackup, STORAGE_KEY } from "@/lib/storage";
import { readVault, writeVault, reconciliation } from "@/lib/vault";
import { monthStats, accountsTotal } from "@/lib/selectors";
import { advanceDateYmd, removalError, removeTransaction } from "@/lib/ledger";
import { fetchCloudVault, saveCloudVault } from "@/lib/supabase";

vi.stubGlobal("crypto", webcrypto);
let userId: string | null = null;
vi.mock("@/components/auth/LoginGate", () => ({ useAuth: () => ({ userId }) }));
vi.mock("@/lib/supabase", () => ({ fetchCloudVault: vi.fn(), saveCloudVault: vi.fn() }));
let api: ReturnType<typeof useFinance> | undefined;
let root: Root | undefined;
function Probe() { api = useFinance(); return null; }
async function start(id: string | null = null) {
  userId = id;
  api = undefined;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  root.render(<StrictMode><FinanceProvider><Probe /></FinanceProvider></StrictMode>);
  await vi.waitFor(() => expect(api).toBeDefined());
}
afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.stubGlobal('indexedDB', new IDBFactory());
  localStorage.clear();
  document.body.replaceChildren();
  vi.resetAllMocks();
});

test("calendar anchors survive short months and leap years", () => {
  expect(advanceDateYmd("2027-01-31", "monthly")).toBe("2027-02-28");
  expect(advanceDateYmd("2027-02-28", "monthly", 31)).toBe("2027-03-31");
  expect(advanceDateYmd("2024-02-29", "yearly")).toBe("2025-02-28");
  expect(advanceDateYmd("2027-12-30", "weekly")).toBe("2028-01-06");
});

test("rejects corrupt backups and preserves deliberate account removal", () => {
  const data = createEmptyData();
  data.accounts.pop();
  expect(parseBackup(JSON.stringify(data)).accounts).toHaveLength(2);
  const tx = { id: "test", kind: "income", amount: 10, accountId: "acc-cash", date: "2027-01-31" };
  for (const change of [{ kind: "unknown" }, { kind: "transfer" }, { accountId: "missing" }, { amount: -1 }, { date: "bad" }]) {
    expect(() => parseBackup(JSON.stringify({ ...data, transactions: [{ ...tx, ...change }] }))).toThrow();
  }
  expect(() => parseBackup(JSON.stringify({ ...data, transactions: [tx, tx] }))).toThrow();
});

test("encrypted snapshots survive reopening, reject stale writes and keep previous data", async () => {
  const snapshot = { revision: 0, dirty: true, base: "a", data: createEmptyData() };
  const current = await writeVault("owner", snapshot);
  expect(await readVault("owner")).toEqual(current);
  expect(await readVault("other")).toBeNull();
  await expect(writeVault("owner", snapshot)).rejects.toThrow();
  await writeVault("owner", { ...current, dirty: false }, true);
  expect(await readVault("owner", true)).toEqual(current);
});

test("offline changes are never pushed over another device's edits", () => {
  const local = { revision: 1, dirty: true, base: "first", data: createEmptyData() };
  const remote = createEmptyData();
  remote.accounts[0].openingBalance = 300;
  expect(reconciliation(local, remote, "second")).toBe("conflict");
  expect(reconciliation(local, remote, "first")).toBe("push");
  expect(reconciliation({ ...local, dirty: false }, remote, "second")).toBe("pull");
  expect(reconciliation(local, null, null)).toBe("conflict");
});

test("local migration, installments, recurring, transfers, debt and savings", async () => {
  const original = createEmptyData();
  original.accounts[0].openingBalance = 1000;
  const raw = JSON.stringify(original);
  localStorage.setItem(STORAGE_KEY, raw);
  await start();
  const accountId = "acc-cash";
  const date = "2027-01-31";
  const item = { title: "demo", accountId, nextDueDate: date };
  api!.addInstallment({ ...item, installmentAmount: 100, totalCount: 3 });
  await vi.waitFor(() => expect(api!.installments).toHaveLength(1));
  const id = api!.installments[0].id;
  api!.payInstallmentNext(id);
  await vi.waitFor(() => expect(api!.balances[accountId]).toBe(900));
  expect(api!.installments[0].nextDueDate).toBe("2027-02-28");
  const first = api!.transactions[0];
  api!.payInstallmentNext(id);
  await vi.waitFor(() => expect(api!.installments[0].nextDueDate).toBe("2027-03-31"));
  expect(removalError(api!.data, first)).toBeTruthy();
  api!.deleteTransaction(api!.transactions[0].id);
  api!.deleteTransaction(first.id);
  await vi.waitFor(() => expect(api!.installments[0].paidCount).toBe(0));
  expect(api!.installments[0].nextDueDate).toBe(date);
  api!.addRecurring({ ...item, amount: 30, kind: "expense", cadence: "monthly" });
  await vi.waitFor(() => expect(api!.recurring).toHaveLength(1));
  api!.logRecurringNow(api!.recurring[0].id);
  await vi.waitFor(() => expect(api!.recurring[0].nextDueDate).toBe("2027-02-28"));
  api!.deleteTransaction(api!.transactions[0].id);
  api!.addTransaction({ ...item, kind: "transfer", toAccountId: "acc-instapay", amount: 40, date });
  api!.addDebt({ accountId, person: "demo", direction: "borrowed", affectBalance: true, amount: 200, date });
  api!.addGoal({ name: "demo", target: 500, color: "green", icon: "icon" });
  await vi.waitFor(() => expect(api!.balances[accountId]).toBe(1160));
  expect(api!.recurring[0].nextDueDate).toBe(date);
  expect(api!.netWorth).toBe(1000);
  api!.payDebt(api!.debts[0].id, { amount: 100, accountId, date });
  api!.depositToGoal(api!.goals[0].id, 20, accountId);
  await vi.waitFor(() => expect(api!.balances[accountId]).toBe(1040));
  expect(api!.netWorth).toBe(1000);
  api!.deleteAccount(accountId);
  api!.deleteTransaction(api!.transactions[1].id);
  await vi.waitFor(() => expect(api!.debts[0].payments).toHaveLength(0));
  await vi.waitFor(async () => expect((await readVault("local"))?.data.transactions).toHaveLength(3));
  root!.unmount();
  await start();
  expect(api!.balances[accountId]).toBe(1140);
  expect(api!.goals[0].saved).toBe(20);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
});

test("offline edits survive remount and conflict blocks automatic overwrite", async () => {
  const cloud = createEmptyData();
  vi.mocked(fetchCloudVault).mockResolvedValueOnce({ data: cloud, updated_at: "first" }).mockRejectedValue(new Error("offline"));
  await start("test-cloud");
  api!.addTransaction({ title: "local", amount: 20, kind: "income", date: "2027-01-01", accountId: "acc-cash" });
  await vi.waitFor(async () => expect((await readVault("test-cloud"))?.dirty).toBe(true));
  root!.unmount();
  await start("test-cloud");
  await vi.waitFor(() => expect(api!.syncState).toBe("error"));
  expect(api!.transactions[0].title).toBe("local");
  vi.mocked(fetchCloudVault).mockResolvedValue({ data: cloud, updated_at: "second" });
  await api!.syncNow();
  await vi.waitFor(() => expect(document.body.textContent).toContain("اختلاف"));
  expect(saveCloudVault).not.toHaveBeenCalled();
});

test("legacy installment cancellation requires an explicit original date", () => {
  const data = createEmptyData();
  const fields = { accountId: "acc-cash", title: "example" };
  data.installments.push({ ...fields, id: "plan", installmentAmount: 100, paidCount: 1, totalCount: 3, nextDueDate: "2027-03-03", createdAt: "2027-01-01" });
  data.transactions.push({ ...fields, id: "pay", refId: "plan", amount: 100, kind: "expense", date: "2027-01-20", createdAt: "2027-01-20" });
  expect(removeTransaction(data, "pay")).toBe(data);
  expect(removeTransaction(data, "pay", "2027-02-30")).toBe(data);
  expect(removeTransaction(data, "pay", "2027-01-31").installments[0]).toMatchObject({ paidCount: 0, nextDueDate: "2027-01-31" });
});

test("first cloud login does not upload legacy data without confirmation", async () => {
  const raw = JSON.stringify(createEmptyData());
  localStorage.setItem(STORAGE_KEY, raw);
  vi.mocked(fetchCloudVault).mockResolvedValue(null);
  userId = "empty-cloud";
  root = createRoot(document.body.appendChild(document.createElement("div")));
  root.render(<FinanceProvider><Probe /></FinanceProvider>);
  await vi.waitFor(() => expect(document.body.textContent).toContain("اعتماد بيانات الجهاز"));
  expect(saveCloudVault).not.toHaveBeenCalled();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
});

test("sync reads before pushing, stores the new base and recovers failed writes", async () => {
  const cloud = createEmptyData();
  vi.mocked(fetchCloudVault).mockResolvedValue({ data: cloud, updated_at: "first" });
  vi.mocked(saveCloudVault).mockRejectedValueOnce(new Error("offline")).mockResolvedValue("second");
  await start("reader");
  api!.addTransaction({ title: "new", amount: 100, accountId: "acc-cash", date: "2027-01-01", kind: "expense" });
  await api!.syncNow();
  expect((await readVault("reader"))?.dirty).toBe(true);
  await api!.syncNow();
  expect(saveCloudVault).toHaveBeenLastCalledWith("reader", expect.objectContaining({ transactions: [expect.objectContaining({ amount: 100 })] }), "first");
  expect(await readVault("reader")).toMatchObject({ dirty: false, base: "second" });
});

test("restore keeps previous snapshot and rejects invalid input before replacement", async () => {
  await start();
  const data = createEmptyData();
  data.accounts[0].openingBalance = 123;
  expect(() => api!.importBackup("{}")).toThrow();
  api!.importBackup(JSON.stringify(data));
  await vi.waitFor(async () => expect((await readVault("local"))?.data.accounts[0].openingBalance).toBe(123));
  expect((await readVault("local", true))?.data.accounts[0].openingBalance).toBe(0);
});

test("failed local save warns the user without destroying a newer tab's data", async () => {
  await start();
  const original = (await readVault("local"))!;
  original.data.accounts[0].openingBalance = 200;
  await writeVault("local", original);
  api!.setTheme("dark");
  await vi.waitFor(() => expect(document.body.textContent).toContain("تبويب آخر"));
  expect((await readVault("local"))?.data.accounts[0].openingBalance).toBe(200);
});

test("split expense and receipt survive storage, template editing, undo and category removal", async () => {
  await start();
  const splits = [{ categoryId: "food", amount: 7.55 }, { categoryId: "transport", amount: 2.45 }];
  const receipts = ["data:image/jpeg;base64,/9j/4AAQ/9k="];
  const details = { title: "عمل", accountId: "acc-cash", note: "ملاحظة", kind: "expense" as const, amount: 10, splits };
  const input = { ...details, date: "2027-01-03", receipts };
  expect(api!.addTransaction({ ...input, amount: 9 })).toBe(false);
  expect(api!.addTransaction(input)).toBe(true);
  expect(api!.addPreset({ ...details, icon: "ri-cup-line", color: "#000000" })).toBe(true);
  await vi.waitFor(async () => expect((await readVault("local"))?.data.presets).toHaveLength(1));
  root!.unmount();
  await start();
  expect(api!.transactions[0]).toMatchObject(input);
  expect(api!.balances["acc-cash"]).toBe(-10);
  const preset = api!.presets[0];
  expect(api!.updatePreset(preset.id, { ...preset, title: "يوم آخر" })).toBe(true);
  expect(api!.triggerPreset(preset.id)).toBe(true);
  await vi.waitFor(() => expect(api!.balances["acc-cash"]).toBe(-20));
  expect(api!.transactions[0]).toMatchObject({ ...details, title: "يوم آخر" });
  expect(api!.transactions[0].receipts).toBeUndefined();
  const undo = document.querySelector<HTMLButtonElement>(".transaction-undo button");
  expect(undo?.textContent).toBe("تراجع");
  undo!.click();
  await vi.waitFor(() => expect(api!.balances["acc-cash"]).toBe(-10));
  expect(api!.transactions[0]).toMatchObject(input);
  api!.deleteCategory("transport");
  await vi.waitFor(async () => expect((await readVault("local"))?.data.transactions[0].categoryId).toBe("food"));
  expect(api!.presets[0].splits).toBeUndefined();
  expect(api!.transactions[0].receipts).toEqual(receipts);
  expect(api!.updateTransaction(api!.transactions[0].id, { ...input, splits: undefined, categoryId: "food", receipts: undefined })).toBe(true);
  await vi.waitFor(async () => expect((await readVault("local"))?.data.transactions[0].receipts).toBeUndefined());
});

test("transfer preset and recurring undo restore balances and schedule", async () => {
  await start();
  const item = { title: "اختبار", accountId: "acc-cash", amount: 50 };
  api!.addPreset({ ...item, kind: "transfer", toAccountId: "acc-instapay", icon: "ri-bank-line", color: "#abcdef" });
  api!.addRecurring({ ...item, kind: "expense", cadence: "monthly", nextDueDate: "2027-01-31" });
  await vi.waitFor(() => expect(api!.presets).toHaveLength(1));
  api!.triggerPreset(api!.presets[0].id);
  await vi.waitFor(() => expect(api!.balances["acc-instapay"]).toBe(50));
  api!.logRecurringNow(api!.recurring[0].id);
  await vi.waitFor(() => expect(api!.recurring[0].nextDueDate).toBe("2027-02-28"));
  document.querySelector<HTMLButtonElement>(".transaction-undo button")!.click();
  await vi.waitFor(() => expect(api!.recurring[0].nextDueDate).toBe("2027-01-31"));
  expect(api!.balances["acc-cash"]).toBe(-50);
  expect(api!.transactions).toHaveLength(1);
  expect(api!.transactions[0].kind).toBe("transfer");
  await vi.waitFor(async () => expect((await readVault("local"))?.data.recurring[0].nextDueDate).toBe("2027-01-31"));
});

test.each(["wallet", "vodafone"] as const)("%s balance and transfers survive reopening alongside the original accounts", async type => {
  await start();
  const previous = api!.accounts;
  api!.addAccount({ name: "مصاريف الشغل", type, openingBalance: 400, color: "#C94F5A", icon: "ri-smartphone-line" });
  await vi.waitFor(() => expect(api!.accounts.length).toBe(previous.length + 1));
  const wallet = api!.accounts.find(item => item.name === "مصاريف الشغل")!;
  expect(accountsTotal(api!.data)).toBe(400);
  expect(api!.transactions).toHaveLength(0);
  const fields = { accountId: wallet.id, date: "2027-01-05", title: "تجربة" };
  api!.addTransaction({ ...fields, kind: "transfer", amount: 100, toAccountId: previous[0].id });
  api!.addTransaction({ ...fields, kind: "expense", amount: 20.5 });
  await vi.waitFor(async () => expect((await readVault("local"))?.data.transactions).toHaveLength(2));
  root!.unmount();
  await start();
  expect(api!.accounts).toEqual([...previous, wallet]);
  expect(accountsTotal(api!.data)).toBe(379.5);
  expect(monthStats(api!.transactions, "2027-01")).toMatchObject({ income: 0, expense: 20.5 });
  expect(api!.balances[wallet.id]).toBe(279.5);
  expect(api!.balances[previous[0].id]).toBe(100);
});
