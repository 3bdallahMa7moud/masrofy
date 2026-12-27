import type { RouteObject } from "react-router-dom";
import NotFound from "../pages/NotFound";
import AppShell from "@/components/layout/AppShell";
import Dashboard from "@/pages/dashboard/page";
import TransactionsPage from "@/pages/transactions/page";
import AccountsPage from "@/pages/accounts/page";
import BudgetsPage from "@/pages/budgets/page";
import DebtsPage from "@/pages/debts/page";
import GoalsPage from "@/pages/goals/page";
import RecurringPage from "@/pages/recurring/page";
import WealthPage from "@/pages/wealth/page";
import ReportsPage from "@/pages/reports/page";
import SettingsPage from "@/pages/settings/page";

const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <Dashboard /> },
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
