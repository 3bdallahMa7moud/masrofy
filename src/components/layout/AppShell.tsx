import { Suspense, useEffect, useState, useCallback } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar, { BrandMark, SidebarNav, SidebarFoot } from "@/components/layout/Sidebar";
import BottomNav from "@/components/layout/BottomNav";
import ThemeToggle from "@/components/layout/ThemeToggle";
import PrivacyToggle from "@/components/layout/PrivacyToggle";
import BackupReminder from "@/components/layout/BackupReminder";
import { QuickAddProvider, useQuickAdd } from "@/components/transaction/QuickAddProvider";
import Search from "./Search";

function KeyboardShortcuts() {
  const { openQuickAdd } = useQuickAdd();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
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

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", close);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", close);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="القائمة" className="fixed inset-0 z-50 lg:hidden">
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
        <div className="no-scrollbar flex flex-1 flex-col overflow-y-auto">
          <SidebarNav onNavigate={onClose}/>
          <SidebarFoot/>
        </div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [location.pathname, location.search]);

  return (
    <QuickAddProvider>
      <KeyboardShortcuts />
      <div className="app-shell flex min-h-screen w-full bg-background-100">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="phone-top lg:hidden">
            <BrandMark />
            <div className="flex items-center gap-1.5">
              <Search />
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

          <main className="workspace">
            {location.pathname !== "/" && <BackupReminder />}
            <div key={location.pathname === "/" ? "/" : location.key} className="route animate-fade-up">
              <Suspense fallback={<p role="status">جارٍ التحميل…</p>}><Outlet /></Suspense>
            </div>
          </main>

          <BottomNav onMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
        </div>
      </div>
      <MobileDrawer open={menuOpen} onClose={closeMenu} />
    </QuickAddProvider>
  );
}
