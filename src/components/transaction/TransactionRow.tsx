import { categoryAmount } from "@/lib/transactionTools";
import type { Category, Transaction } from "@/types";
import { formatDate, formatMoney, relativeDay } from "@/lib/format";

interface TransactionRowProps {
  transaction: Transaction;
  categories: Category[];
  accountName?: string;
  showDate?: boolean;
  selectedCategory?: string;
  onRepeat?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

const OUT_KINDS: Transaction["kind"][] = ["expense", "lend", "debt_out", "save"];

export function transactionVisual(transaction: Transaction, categories: Category[]) {
  const category = categories.find((item) => item.id === transaction.categoryId);
  switch (transaction.kind) {
    case "expense":
      if (transaction.splits) return {
        icon: "ri-pie-chart-line", color: "#2F7E6A", tone: "expense" as const,
        label: transaction.splits.map(part => categories.find(c => c.id === part.categoryId)?.name ?? "أخرى").join(" + "),
      };
      return {
        icon: category?.icon || "ri-shopping-bag-3-line",
        color: category?.color || "#8A8F98",
        label: category?.name || "بدون تصنيف",
        tone: "expense" as const,
      };
    case "income":
      return { icon: "ri-arrow-down-line", color: "#2f8f6b", label: "دخل", tone: "income" as const };
    case "transfer":
      return { icon: "ri-arrow-left-right-line", color: "#6b7fd7", label: "تحويل بين الحسابات", tone: "neutral" as const };
    case "lend":
      return { icon: "ri-user-received-line", color: "#c48b2c", label: "إقراض", tone: "neutral" as const };
    case "borrow":
      return { icon: "ri-user-shared-line", color: "#c48b2c", label: "اقتراض", tone: "neutral" as const };
    case "debt_in":
      return { icon: "ri-hand-coin-line", color: "#2f8f6b", label: "استلام سداد", tone: "income" as const };
    case "debt_out":
      return { icon: "ri-hand-coin-line", color: "#c9544f", label: "سداد دين", tone: "neutral" as const };
    case "save":
      return { icon: "ri-flag-2-line", color: "#3aa6a0", label: "إيداع ادخار", tone: "neutral" as const };
    case "save_out":
      return { icon: "ri-flag-2-line", color: "#3aa6a0", label: "سحب من ادخار", tone: "neutral" as const };
    default:
      return { icon: "ri-exchange-line", color: "#8A8F98", label: "معاملة", tone: "neutral" as const };
  }
}

export default function TransactionRow({
  transaction,
  categories,
  accountName,
  showDate = true,
  onEdit,
  selectedCategory,
  onRepeat,
  onDelete,
}: TransactionRowProps) {
  const visual = transactionVisual(transaction, categories);
  const isOut = OUT_KINDS.includes(transaction.kind);

  return (
    <div className="tx-row group flex items-center gap-3 rounded-xl px-1 py-2.5 transition-colors hover:bg-background-100">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${visual.color}1f`, color: visual.color }}
      >
        <i className={`${visual.icon} text-base`} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground-950">{transaction.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-foreground-500">
          <span>{visual.label}</span>
          {!!transaction.receipts?.length && <span title="افتح التعديل لعرض الإيصالات"><i className="ri-attachment-2" /> {transaction.receipts.length}</span>}
          {accountName ? (
            <>
              <span className="text-foreground-300">•</span>
              <span>{accountName}</span>
            </>
          ) : null}
          {showDate ? (
            <>
              <span className="text-foreground-300">•</span>
              <span>{relativeDay(transaction.date)}</span>
            </>
          ) : null}
        </p>
      </div>

      <div className="tx-value shrink-0 text-end">
        <p
          className={`text-sm font-semibold tabular-nums ${
            isOut ? "text-expense" : transaction.kind === "income" || transaction.kind === "debt_in" || transaction.kind === "save_out" ? "text-income" : "text-foreground-800"
          }`}
        >
          <bdi dir="ltr">{isOut ? "−" : transaction.kind === "transfer" ? "" : "+"}{formatMoney(selectedCategory ? categoryAmount(transaction, selectedCategory) : transaction.amount, { currency: false })}</bdi> <small>ج.م</small>
        </p>
        {selectedCategory && transaction.splits && <p className="text-[10px] tabular-nums">من {formatMoney(transaction.amount)}</p>}
        <p className="text-[10px] text-foreground-400">{formatDate(transaction.date)}</p>
      </div>

      {onRepeat || onEdit || onDelete ? (
        <div className="tx-tools flex shrink-0 items-center gap-1">
          {onRepeat && (
            <button type="button" title="تكرار المعاملة بالكامل بتاريخ اليوم" aria-label={"تكرار " + transaction.title + " بالكامل بتاريخ اليوم"}
              onClick={onRepeat} className="flex cursor-pointer items-center justify-center rounded-lg text-primary-700">
              <i className="ri-repeat-line text-sm" aria-hidden="true" />
            </button>
          )}
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`تعديل ${transaction.title}`}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-primary-700"
            >
              <i className="ri-edit-line text-sm" aria-hidden="true" />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              aria-label={`حذف ${transaction.title}`}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-expense-soft hover:text-expense"
            >
              <i className="ri-delete-bin-line text-sm" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}