import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "accent" | "secondary" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: string;
  block?: boolean;
  children?: ReactNode;
}

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary-600 text-background-50 hover:bg-primary-700 active:bg-primary-800 shadow-sm",
  accent: "bg-accent-500 text-accent-950 hover:bg-accent-600 active:bg-accent-700 shadow-sm",
  secondary: "bg-secondary-100 text-secondary-900 hover:bg-secondary-200 dark:bg-secondary-100 dark:text-secondary-900",
  outline:
    "border border-background-300 bg-background-50 text-foreground-900 hover:border-primary-400 hover:text-primary-700",
  ghost: "text-foreground-700 hover:bg-background-200 hover:text-foreground-950",
  danger: "bg-expense-soft text-expense-500 hover:brightness-95 dark:text-expense-500",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-11 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-sm gap-2 rounded-xl",
  icon: "h-9 w-9 rounded-lg justify-center",
};

export default function Button({
  variant = "primary",
  size = "md",
  icon,
  block,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`action-button inline-flex items-center justify-center font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${block ? "w-full" : ""} ${className}`}
      {...rest}
    >
      {icon ? <i className={`${icon} text-base leading-none`} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}