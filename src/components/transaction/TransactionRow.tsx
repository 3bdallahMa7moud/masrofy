import type { Category, Transaction } from "@/types";
import { formatDate, formatMoney, relativeDay } from "@/lib/format";

interface TransactionRowProps {
  transaction: Transaction;
  categories: Category[];
  accountName?: string;
  showDate?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

const OUT_KINDS: Transaction["kind"][] = ["expense", "lend", "debt_out", "save"];

export function transactionVisual(transaction: Transaction, categories: Category[]) {
  const category = categories.find((item) => item.id === transaction.categoryId);
  switch (transaction.kind) {
    case "expense":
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
  onDelete,
}: TransactionRowProps) {
  const visual = transactionVisual(transaction, categories);
  const isOut = OUT_KINDS.includes(transaction.kind);

  return (
    <div className="group flex items-center gap-3 rounded-xl px-1 py-2.5 transition-colors hover:bg-background-100">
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

      <div className="shrink-0 text-end">
        <p
          className={`text-sm font-semibold tabular-nums ${
            isOut ? "text-expense" : transaction.kind === "income" || transaction.kind === "debt_in" || transaction.kind === "save_out" ? "text-income" : "text-foreground-800"
          }`}
        >
          {isOut ? "−" : "+"}
          {formatMoney(transaction.amount, { currency: false })}
        </p>
        <p className="text-[10px] text-foreground-400">{formatDate(transaction.date)}</p>
      </div>

      {onEdit || onDelete ? (
        <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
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