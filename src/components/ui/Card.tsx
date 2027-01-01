import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padded?: boolean;
}

export default function Card({ children, className = "", padded = true, ...rest }: CardProps) {
  return (
    <div
      className={`panel min-w-0 rounded-2xl border border-background-200 bg-background-50 shadow-card ${padded ? "p-4 md:p-5" : ""} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  icon?: string;
  action?: ReactNode;
}

export function CardHeader({ title, subtitle, icon, action }: CardHeaderProps) {
  return (
    <div className="panel-title mb-4 flex items-start justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        {icon ? (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-50 dark:text-primary-700">
            <i className={`${icon} text-base`} aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h3 className="font-heading text-sm font-semibold text-foreground-950 md:text-base">{title}</h3>
          {subtitle ? <p className="mt-1 text-xs leading-relaxed text-foreground-500">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}