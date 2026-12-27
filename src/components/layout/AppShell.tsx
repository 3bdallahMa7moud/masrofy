import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar, { BrandMark, SidebarNav } from "@/components/layout/Sidebar";
import BottomNav from "@/components/layout/BottomNav";
import ThemeToggle from "@/components/layout/ThemeToggle";
import PrivacyToggle from "@/components/layout/PrivacyToggle";
import BackupReminder from "@/components/layout/BackupReminder";
import { QuickAddProvider, useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { useAuth } from "@/components/auth/LoginGate";
import { useFinance } from "@/context/FinanceContext";
import { formatMoney } from "@/lib/format";

function KeyboardShortcuts() {
  const { openQuickAdd } = useQuickAdd();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        openQuickAdd("expense");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openQuickAdd]);
  return null;
}

function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { netWorth } = useFinance();
  const { lockApp } = useAuth();

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button
        type="button"
        aria-label="إغلاق القائمة"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-pointer bg-scrim backdrop-blur-sm animate-fade-in"
      />
      <div className="absolute inset-y-0 start-0 flex w-[280px] max-w-[85%] flex-col border-e border-background-200 bg-background-50 p-4 shadow-float animate-slide-up">
        <div className="flex items-center justify-between gap-2">
          <BrandMark />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-background-100 text-foreground-600"
          >
            <i className="ri-close-line text-lg" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-5 flex-1 overflow-y-auto">
          <SidebarNav onNavigate={onClose} />
        </div>
        <div className="mt-3 rounded-xl border border-background-200 bg-background-100 p-3">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] text-foreground-500">إجمالي أموالي</span>
            <div className="flex items-center gap-1">
              <PrivacyToggle />
              <ThemeToggle />
            </div>
          </div>
          <p className="mt-1 font-heading text-sm font-semibold tabular-nums text-primary-700 dark:text-primary-600">
            {formatMoney(netWorth)}
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              lockApp();
            }}
            className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-background-200 bg-background-50 py-2 text-xs font-medium text-foreground-700 transition-colors hover:bg-expense-soft hover:text-expense"
          >
            <i className="ri-lock-line text-sm" aria-hidden="true" />
            قفل التطبيق
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [location.pathname]);

  return (
    <QuickAddProvider>
      <KeyboardShortcuts />
      <div className="flex min-h-screen w-full bg-background-100">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-background-200 bg-background-50/95 px-4 backdrop-blur lg:hidden">
            <BrandMark />
            <div className="flex items-center gap-1.5">
              <PrivacyToggle />
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="فتح القائمة"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-background-200 bg-background-50 text-foreground-600"
              >
                <i className="ri-menu-line text-lg" aria-hidden="true" />
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-4 md:px-6 md:pt-6 lg:pb-10">
            <BackupReminder />
            <div key={location.pathname} className="animate-fade-up">
              <Outlet />
            </div>
          </main>

          <BottomNav onMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
        </div>
      </div>
      <MobileDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
    </QuickAddProvider>
  );
}
