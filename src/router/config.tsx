import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import NotFound from "../pages/NotFound";
import AppShell from "@/components/layout/AppShell";
const Dashboard = lazy(() => import("@/pages/dashboard/page"));
const TransactionsPage = lazy(() => import("@/pages/transactions/page"));
const AccountsPage = lazy(() => import("@/pages/accounts/page"));
const BudgetsPage = lazy(() => import("@/pages/budgets/page"));
const DebtsPage = lazy(() => import("@/pages/debts/page"));
const GoalsPage = lazy(() => import("@/pages/goals/page"));
const RecurringPage = lazy(() => import("@/pages/recurring/page"));
const WealthPage = lazy(() => import("@/pages/wealth/page"));
const CashflowPage = lazy(() => import("@/pages/cashflow/page"));
const ReportsPage = lazy(() => import("@/pages/reports/page"));
const SettingsPage = lazy(() => import("@/pages/settings/page"));

const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "cashflow", element: <CashflowPage /> },
      { path: "transactions", element: <TransactionsPage /> },
      { path: "accounts", element: <AccountsPage /> },
      { path: "budgets", element: <BudgetsPage /> },
      { path: "recurring", element: <RecurringPage /> },
      { path: "wealth", element: <WealthPage /> },
      { path: "debts", element: <DebtsPage /> },
      { path: "goals", element: <GoalsPage /> },
      { path: "reports", element: <ReportsPage /> },
      { path: "settings", element: <SettingsPage /> },
    ],
  },
  {
    path: "*",
    element: <NotFound />,
  },
];

export default routes;
