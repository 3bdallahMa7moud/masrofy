export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "لوحة التحكم", shortLabel: "الرئيسية", icon: "ri-dashboard-3-line" },
  { to: "/transactions", label: "المعاملات", shortLabel: "المعاملات", icon: "ri-exchange-line" },
  { to: "/accounts", label: "الحسابات", shortLabel: "الحسابات", icon: "ri-wallet-3-line" },
  { to: "/budgets", label: "الميزانية الشهرية", shortLabel: "الميزانية", icon: "ri-pie-chart-2-line" },
  { to: "/recurring", label: "الاشتراكات والمتكرر", shortLabel: "الاشتراكات", icon: "ri-repeat-2-line" },
  { to: "/wealth", label: "الأقساط والذهب", shortLabel: "الأصول", icon: "ri-coins-line" },
  { to: "/debts", label: "الديون", shortLabel: "الديون", icon: "ri-hand-coin-line" },
  { to: "/goals", label: "أهداف الادخار", shortLabel: "الأهداف", icon: "ri-flag-2-line" },
  { to: "/reports", label: "التقارير", shortLabel: "التقارير", icon: "ri-bar-chart-box-line" },
  { to: "/settings", label: "الإعدادات", shortLabel: "الإعدادات", icon: "ri-settings-3-line" },
];

export const BOTTOM_NAV: NavItem[] = [
  NAV_ITEMS[0],
  NAV_ITEMS[1],
  NAV_ITEMS[8],
  NAV_ITEMS[9],
];
