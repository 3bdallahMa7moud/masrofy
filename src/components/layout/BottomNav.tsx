import { NavLink, useLocation } from "react-router-dom";
import { BOTTOM_NAV } from "@/components/layout/navItems";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";

interface BottomNavProps {
  onMenu: () => void;
  menuOpen: boolean;
}

export default function BottomNav({ onMenu, menuOpen }: BottomNavProps) {
  const { openQuickAdd } = useQuickAdd();
  const [home, transactions, reports] = BOTTOM_NAV;
  const { pathname } = useLocation();
  const moreActive = ![home, transactions, reports].some(item => item.to === pathname);

  const itemClass = (isActive: boolean) =>
    `flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
      isActive ? "text-primary-700 dark:text-primary-600" : "text-foreground-500"
    }`;

  return (
    <nav
      className="phone-bar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 rounded-3xl px-2 py-1.5 lg:hidden"
      aria-label="التنقل السفلي"
    >
      <div className="mx-auto flex max-w-md items-center">
        <NavLink to={home.to} end className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <span className="flex h-6 w-6 items-center justify-center">
                <i className={`${isActive ? home.icon.replace("-line", "-fill") : home.icon} text-xl`} aria-hidden="true" />
              </span>
              {home.shortLabel}
              <span className={`mt-0.5 h-1 w-1 rounded-full ${isActive ? "bg-primary-600" : "bg-transparent"}`} />
            </>
          )}
        </NavLink>

        <NavLink to={transactions.to} className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <span className="flex h-6 w-6 items-center justify-center">
                <i className={`${transactions.icon} text-xl`} aria-hidden="true" />
              </span>
              {transactions.shortLabel}
              <span className={`mt-0.5 h-1 w-1 rounded-full ${isActive ? "bg-primary-600" : "bg-transparent"}`} />
            </>
          )}
        </NavLink>

        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={() => openQuickAdd("expense")}
            aria-label="إضافة معاملة"
            className="phone-add flex h-12 w-12 -translate-y-1 cursor-pointer items-center justify-center rounded-2xl text-white transition-transform active:scale-95"
          >
            <i className="ri-add-line text-2xl" aria-hidden="true" />
          </button>
        </div>

        <NavLink to={reports.to} className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <span className="flex h-6 w-6 items-center justify-center">
                <i className={`${reports.icon} text-xl`} aria-hidden="true" />
              </span>
              {reports.shortLabel}
              <span className={`mt-0.5 h-1 w-1 rounded-full ${isActive ? "bg-primary-600" : "bg-transparent"}`} />
            </>
          )}
        </NavLink>

        <button type="button" onClick={onMenu} aria-expanded={menuOpen} className={itemClass(menuOpen || moreActive)} aria-label="المزيد من الصفحات">
          <span className="flex h-6 w-6 items-center justify-center">
            <i className="ri-apps-2-line text-xl" aria-hidden="true" />
          </span>
          المزيد
          <span className={`mt-0.5 h-1 w-1 rounded-full ${menuOpen || moreActive ? "bg-primary-600" : "bg-transparent"}`} />
        </button>
      </div>
    </nav>
  );
}