import type { ReactNode } from "react";

type Tone = "primary" | "income" | "expense" | "neutral" | "accent";

const TONES: Record<Tone, { icon: string; value: string }> = {
  primary: { icon: "bg-primary-50 text-primary-700 dark:bg-primary-50 dark:text-primary-700", value: "text-foreground-950" },
  income: { icon: "bg-income-soft text-income", value: "text-income" },
  expense: { icon: "bg-expense-soft text-expense", value: "text-expense" },
  accent: { icon: "bg-accent-50 text-accent-700 dark:bg-accent-50 dark:text-accent-700", value: "text-foreground-950" },
  neutral: { icon: "bg-secondary-100 text-secondary-700 dark:bg-secondary-100 dark:text-secondary-700", value: "text-foreground-950" },
};

interface StatCardProps {
  label: string;
  value: string;
  icon: string;
  tone?: Tone;
  hint?: ReactNode;
  className?: string;
}

export function StatCard({ label, value, icon, tone = "primary", hint, className = "" }: StatCardProps) {
  const styles = TONES[tone];
  return (
    <div
      className={`rounded-2xl border border-background-200 bg-background-50 p-4 shadow-card transition-transform duration-200 hover:-translate-y-0.5 ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-foreground-500">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${styles.icon}`}>
          <i className={`${icon} text-base`} aria-hidden="true" />
        </span>
      </div>
      <p className={`mt-3 font-heading text-lg font-semibold tabular-nums md:text-xl ${styles.value}`}>{value}</p>
      {hint ? <div className="mt-1.5 text-[11px] leading-5 text-foreground-500">{hint}</div> : null}
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-heading text-xl font-semibold text-foreground-950 md:text-2xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-xs leading-6 text-foreground-500 md:text-sm">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}