import { NavLink } from "react-router-dom";
import { NAV_ITEMS } from "@/components/layout/navItems";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { useFinance } from "@/context/FinanceContext";
import { formatMoney } from "@/lib/format";

export function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600 text-background-50 shadow-sm">
        <i className="ri-wallet-3-line text-lg" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block font-heading text-base font-semibold leading-tight text-foreground-950">مصروفاتي</span>
        <span className="block text-[10px] font-medium tracking-wide text-foreground-500">إدارة أموالك بذكاء</span>
      </span>
    </div>
  );
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="التنقل الرئيسي">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          onClick={onNavigate}
          className={({ isActive }) =>
            `group relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors ${
              isActive
                ? "bg-primary-50 font-semibold text-primary-800 dark:bg-primary-50 dark:text-primary-800"
                : "text-foreground-600 hover:bg-background-100 hover:text-foreground-950"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={`absolute inset-y-2 start-0 w-1 rounded-full bg-primary-600 transition-opacity ${
                  isActive ? "opacity-100" : "opacity-0"
                }`}
              />
              <i className={`${item.icon} text-lg ${isActive ? "text-primary-700" : "text-foreground-400"}`} aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function Sidebar() {
  const { netWorth, data } = useFinance();
  const hasClosureLast = Object.keys(data.closures).length > 0;
  return (
    <aside className="sticky top-0 hidden h-screen w-[268px] shrink-0 flex-col border-e border-background-200 bg-background-50 px-4 py-5 lg:flex">
      <div className="px-1">
        <BrandMark />
      </div>

      <div className="mt-6 flex-1 overflow-y-auto no-scrollbar">
        <SidebarNav />
      </div>

      <div className="mt-4 rounded-2xl border border-background-200 bg-background-100 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-foreground-500">إجمالي أموالي</span>
          <ThemeToggle />
        </div>
        <p className="mt-1.5 font-heading text-base font-semibold tabular-nums text-primary-700 dark:text-primary-600">
          {formatMoney(netWorth)}
        </p>
        <p className="mt-1 text-[10px] leading-4 text-foreground-400">
          {hasClosureLast ? "يتم حفظ كل تغيير على جهازك" : "بياناتك محفوظة على جهازك فقط"}
        </p>
      </div>
    </aside>
  );
}