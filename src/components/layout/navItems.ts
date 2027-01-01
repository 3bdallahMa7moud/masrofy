export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "لوحة التحكم", shortLabel: "الرئيسية", icon: "ri-layout-grid-line" },
  { to: "/cashflow", label: "التدفق النقدي", shortLabel: "التدفق", icon: "ri-flow-chart" },
  { to: "/transactions", label: "المعاملات", shortLabel: "المعاملات", icon: "ri-arrow-left-right-line" },
  { to: "/accounts", label: "الحسابات", shortLabel: "الحسابات", icon: "ri-wallet-3-line" },
  { to: "/budgets", label: "الميزانية الشهرية", shortLabel: "الميزانية", icon: "ri-pie-chart-2-line" },
  { to: "/recurring", label: "المعاملات المتكررة", shortLabel: "الاشتراكات", icon: "ri-repeat-2-line" },
  { to: "/wealth", label: "الثروة والأقساط", shortLabel: "الثروة", icon: "ri-vip-diamond-line" },
  { to: "/debts", label: "الديون", shortLabel: "الديون", icon: "ri-hand-coin-line" },
  { to: "/goals", label: "أهداف الادخار", shortLabel: "الأهداف", icon: "ri-flag-2-line" },
  { to: "/reports", label: "التقارير", shortLabel: "التقارير", icon: "ri-bar-chart-grouped-line" },
  { to: "/settings", label: "الإعدادات", shortLabel: "الإعدادات", icon: "ri-settings-3-line" },
];

export const BOTTOM_NAV: NavItem[] = [
  NAV_ITEMS[0],
  NAV_ITEMS[2],
  NAV_ITEMS[1],
  NAV_ITEMS[10],
];
