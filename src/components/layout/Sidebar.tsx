import { Link, NavLink } from "react-router-dom";
import { NAV_ITEMS } from "@/components/layout/navItems";
import { useAuth } from "@/components/auth/LoginGate";
import { useFinance } from "@/context/FinanceContext";
import { formatMoney } from "@/lib/format";

export function BrandMark() {
  return <Link to="/" className="identity"><img src="/icon.svg" alt="" width="42" height="42"/>مصروفاتي</Link>;
}

const groups = [
  { title: "الرئيسية", items: ["/", "/cashflow", "/transactions", "/accounts", "/reports"] },
  { title: "التخطيط والثروة", items: ["/budgets", "/wealth", "/goals", "/debts", "/recurring"] },
  { title: "التفضيلات", items: ["/settings"] },
];

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="side-links" aria-label="التنقل الرئيسي">
      {groups.map(group => (
        <div key={group.title}>
          <p>{group.title}</p>
          {group.items.map(path => {
            const item = NAV_ITEMS.find(i => i.to === path)!;
            return <NavLink key={item.to} to={item.to} end={item.to === "/"} onClick={onNavigate}>
              {({ isActive }) => <>
                <i className={isActive ? item.icon.replace("-line", "-fill") : item.icon} aria-hidden="true"/>
                {item.label}
              </>}
            </NavLink>;
          })}
        </div>
      ))}
    </nav>
  );
}

export function SidebarFoot() {
  const { netWorth, syncState, syncNow } = useFinance();
  const { lockApp, isCloudAuth } = useAuth();
  const syncing = syncState === "loading" || syncState === "syncing";
  const failed = syncState === "error";
  return <div className="side-foot">
    <div className="side-total">
      <div className="flex items-center justify-between">
        <span>صافي أموالي</span><i className="ri-wallet-3-line text-base" aria-hidden="true"/>
      </div>
      <strong className="block tabular-nums">{formatMoney(netWorth)}</strong>
      <button onClick={() => void syncNow()} disabled={syncing || (!failed && !isCloudAuth)}
        className={failed ? "text-expense" : ""} title={isCloudAuth || failed ? "المزامنة الآن" : "الحفظ المحلي"}>
        <i className={failed ? "ri-error-warning-line" : syncing ? "ri-loader-4-line animate-spin" : isCloudAuth ? "ri-cloud-line" : "ri-shield-check-line"} aria-hidden="true" />
        {failed ? "تعذر الحفظ، أعد المحاولة" : syncing ? "جارٍ المزامنة…" : isCloudAuth ? "تمت المزامنة" : "حفظ محلي على الجهاز"}
      </button>
    </div>
    <button className="side-lock" onClick={lockApp}><i className="ri-lock-2-line" aria-hidden="true"/>قفل التطبيق</button>
  </div>;
}

export default function Sidebar() {
  return <aside className="desktop-side">
    <BrandMark/>
    <div className="no-scrollbar flex flex-1 flex-col overflow-y-auto">
      <SidebarNav/>
      <SidebarFoot/>
    </div>
  </aside>;
}
