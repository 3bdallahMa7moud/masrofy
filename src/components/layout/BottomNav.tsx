import { NavLink } from "react-router-dom";
import { BOTTOM_NAV } from "@/components/layout/navItems";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";

interface BottomNavProps {
  onMenu: () => void;
  menuOpen: boolean;
}

export default function BottomNav({ onMenu, menuOpen }: BottomNavProps) {
  const { openQuickAdd } = useQuickAdd();
  const [home, transactions, reports] = BOTTOM_NAV;

  const itemClass = (isActive: boolean) =>
    `flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] transition-colors ${
      isActive ? "text-primary-700 dark:text-primary-600" : "text-foreground-500"
    }`;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-background-200 bg-background-50/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur lg:hidden"
      aria-label="التنقل السفلي"
    >
      <div className="mx-auto flex max-w-md items-center">
        <NavLink to={home.to} end className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <span className="flex h-6 w-6 items-center justify-center">
                <i className={`${home.icon} text-lg`} aria-hidden="true" />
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
                <i className={`${transactions.icon} text-lg`} aria-hidden="true" />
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
            className="-mt-4 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-primary-600 text-background-50 shadow-float transition-transform active:scale-95"
          >
            <i className="ri-add-line text-2xl" aria-hidden="true" />
          </button>
        </div>

        <NavLink to={reports.to} className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <span className="flex h-6 w-6 items-center justify-center">
                <i className={`${reports.icon} text-lg`} aria-hidden="true" />
              </span>
              {reports.shortLabel}
              <span className={`mt-0.5 h-1 w-1 rounded-full ${isActive ? "bg-primary-600" : "bg-transparent"}`} />
            </>
          )}
        </NavLink>

        <button type="button" onClick={onMenu} className={itemClass(menuOpen)} aria-label="المزيد من الصفحات">
          <span className="flex h-6 w-6 items-center justify-center">
            <i className="ri-menu-4-line text-lg" aria-hidden="true" />
          </span>
          المزيد
          <span className={`mt-0.5 h-1 w-1 rounded-full ${menuOpen ? "bg-primary-600" : "bg-transparent"}`} />
        </button>
      </div>
    </nav>
  );
}