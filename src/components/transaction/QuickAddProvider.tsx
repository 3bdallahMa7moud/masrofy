import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Transaction } from "@/types";
import TransactionModal from "@/components/transaction/TransactionModal";

type QuickKind = "expense" | "income" | "transfer";

interface QuickAddContextValue {
  openQuickAdd: (kind?: QuickKind, transaction?: Transaction | null, accountId?: string) => void;
}

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<QuickKind>("expense");
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [presetAccount, setPresetAccount] = useState<string | undefined>(undefined);

  const openQuickAdd = useCallback(
    (nextKind: QuickKind = "expense", transaction?: Transaction | null, accountId?: string) => {
      setKind(nextKind);
      setEditing(transaction || null);
      setPresetAccount(accountId);
      setOpen(true);
    },
    [],
  );

  const close = useCallback(() => { setOpen(false); setEditing(null); }, []);
  const value = useMemo(() => ({ openQuickAdd }), [openQuickAdd]);

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      {open && <TransactionModal
        open={open}
        onClose={close}
        defaultKind={kind}
        transaction={editing}
        defaultAccountId={presetAccount}
      />}
    </QuickAddContext.Provider>
  );
}

export function useQuickAdd(): QuickAddContextValue {
  const context = useContext(QuickAddContext);
  if (!context) throw new Error("useQuickAdd must be used inside QuickAddProvider");
  return context;
}