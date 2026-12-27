import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: string;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}

export default function EmptyState({ icon, title, description, action, compact }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-background-300 bg-background-100/60 text-center ${
        compact ? "px-4 py-8" : "px-6 py-12"
      }`}
    >
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-background-200 text-foreground-500">
        <i className={`${icon} text-2xl`} aria-hidden="true" />
      </span>
      <p className="font-heading text-sm font-semibold text-foreground-900">{title}</p>
      {description ? (
        <p className="mt-1.5 max-w-xs text-xs leading-6 text-foreground-500">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}