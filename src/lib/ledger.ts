import { validSplits } from "@/lib/transactionTools";
import { validReceipts } from "@/lib/receipts";
import type { FinanceData, RecurringCadence, Transaction, TransactionInput } from "@/types";

export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, "0")).join("-");
}

export function advanceDateYmd(ymd: string, cadence: RecurringCadence, anchor = Number(ymd.slice(-2))) {
  const [year, month, day] = ymd.split("-").map(Number);
  if (cadence === "weekly") return localDay(new Date(year, month - 1, day + 7));
  const next = new Date(year, month - 1 + (cadence === "yearly" ? 12 : 1), 1);
  const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(anchor, last));
  return localDay(next);
}

export function canRemoveAccount(data: FinanceData, id: string) {
  return data.accounts.length > 1 &&
    !data.transactions.some(t => (t.accountId === id || t.toAccountId === id) && (t.refId || t.kind === "transfer" || t.kind === "save_out")) &&
    !data.debts.some(d => d.payments.some(p => p.accountId === id)) &&
    !data.presets.some(item => item.toAccountId === id) &&
    ![...data.installments, ...data.recurring, ...data.presets, ...data.gam3eyas].some(item => item.accountId === id);
}

export function validInput(data: FinanceData, input: TransactionInput) {
  const exists = (id?: string) => data.accounts.some(a => a.id === id);
  return Number.isFinite(input.amount) && input.amount > 0 && exists(input.accountId) &&
    (input.splits === undefined || (input.kind === "expense" && !input.categoryId && validSplits(input.splits, input.amount, new Set(data.categories.map(c => c.id))))) &&
    (input.receipts === undefined || validReceipts(input.receipts)) &&
    (input.kind !== "transfer" || (input.toAccountId !== input.accountId && exists(input.toAccountId)));
}

export function removalError(data: FinanceData, tx: Transaction, restoredDate?: string) {
  if (tx.kind === "lend" || tx.kind === "borrow") return "احذف أصل الدين من صفحة الديون حتى يظل سجل السداد متطابقًا.";
  if (tx.kind === "save" || tx.kind === "save_out") {
    const goal = data.goals.find(g => g.id === tx.refId);
    const gam = data.gam3eyas.find(g => g.id === tx.refId);
    if (gam) {
      if (tx.kind === "save_out" && !gam.received) return "تم إلغاء قبض الجمعية مسبقًا.";
      return "";
    }
    if (!goal) return "هذا الهدف مغلق. لا يمكن حذف حركة مدخراته منفردة.";
    if (tx.kind === "save" && goal.saved + 1e-8 < tx.amount) return "ألغِ السحب المرتبط بالهدف قبل حذف الإيداع.";
  }
  const schedule = [...data.installments, ...data.recurring].find(i => i.id === tx.refId);
  if (schedule) {
    if (data.transactions.find(t => t.refId === tx.refId)?.id !== tx.id) return "ألغِ آخر دفعة أولًا للحفاظ على ترتيب المواعيد.";
    if (!tx.previousDueDate && !restoredDate) return "أدخل تاريخ الاستحقاق الأصلي لإلغاء هذه الدفعة القديمة.";
    if (restoredDate && restoredDate >= schedule.nextDueDate) return "اختر موعدًا يسبق الاستحقاق التالي.";
    if (restoredDate && (!/^\d{4}-\d{2}-\d{2}$/.test(restoredDate) || !Number.isFinite(Date.parse(restoredDate)) || new Date(restoredDate).toISOString().slice(0, 10) !== restoredDate)) return "تاريخ الاستحقاق غير صالح.";
  }
  return "";
}

export function removeTransaction(data: FinanceData, id: string, restoredDate?: string): FinanceData {
  const tx = data.transactions.find(t => t.id === id);
  if (!tx || removalError(data, tx, restoredDate)) return data;
  const next = { ...data, transactions: data.transactions.filter(t => t.id !== id) };
  if (!tx.refId) return next;
  if (tx.kind === "debt_in" || tx.kind === "debt_out") {
    next.debts = data.debts.map(d => d.id === tx.refId ? { ...d, payments: d.payments.filter(p => p.id !== id) } : d);
  } else if (tx.kind === "save" || tx.kind === "save_out") {
    const isGam = data.gam3eyas.some(g => g.id === tx.refId);
    if (isGam) {
      const monthMatch = tx.note?.match(/\d{4}-\d{2}/)?.[0];
      next.gam3eyas = data.gam3eyas.map(g => {
        if (g.id !== tx.refId) return g;
        if (tx.kind === "save" && monthMatch) {
          return { ...g, paidMonths: g.paidMonths.filter(m => m !== monthMatch) };
        }
        if (tx.kind === "save_out") {
          return { ...g, received: false };
        }
        return g;
      });
    } else {
      next.goals = data.goals.map(g => g.id === tx.refId
        ? { ...g, saved: Math.max(0, g.saved + (tx.kind === "save" ? -tx.amount : tx.amount)) } : g);
    }
  } else if (tx.previousDueDate || restoredDate) {
    const nextDueDate = tx.previousDueDate ?? restoredDate!;
    next.installments = data.installments.map(i => i.id === tx.refId
      ? { ...i, paidCount: Math.max(0, i.paidCount - 1), nextDueDate, anchorDay: restoredDate ? undefined : i.anchorDay } : i);
    next.recurring = data.recurring.map(i => i.id === tx.refId
      ? { ...i, nextDueDate, anchorDay: restoredDate ? undefined : i.anchorDay, lastLoggedAt: tx.previousLoggedAt ?? next.transactions.find(t => t.refId === tx.refId)?.createdAt } : i);
  }
  return next;
}
