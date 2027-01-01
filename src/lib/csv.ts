import { categoryAmount } from "./transactionTools";
import type { Account, Category, Transaction } from "@/types";
import { formatDate } from "@/lib/format";

export const KIND_LABELS: Record<Transaction["kind"], string> = {
  expense: "مصروف",
  income: "دخل",
  transfer: "تحويل",
  lend: "إقراض",
  borrow: "اقتراض",
  debt_in: "استلام سداد",
  debt_out: "سداد دين",
  save: "إيداع ادخار",
  save_out: "سحب من ادخار",
};

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(value: string | number): string {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function transactionsToCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[],
  categoryId?: string,
): string {
  const accountName = (id?: string) => accounts.find((account) => account.id === id)?.name || "";
  const categoryName = (id?: string) => categories.find((category) => category.id === id)?.name || "";
  const header = ["التاريخ", "النوع", "البيان", "التصنيف", "الحساب", "الحساب المستلم", "المبلغ", "ملاحظات"];
  const rows = transactions.map((tx) => [
    formatDate(tx.date, true),
    KIND_LABELS[tx.kind],
    tx.title,
    categoryId ? categoryName(categoryId) : tx.splits?.map(p => categoryName(p.categoryId) + " (" + p.amount + ")").join(" + ") || categoryName(tx.categoryId),
    accountName(tx.accountId),
    accountName(tx.toAccountId),
    categoryId ? categoryAmount(tx, categoryId) : tx.amount,
    tx.note || "",
  ]);
  const lines = [header, ...rows].map((row) => row.map(escapeCsv).join(","));
  return `\uFEFF${lines.join("\r\n")}`;
}