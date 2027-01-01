import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const SIZES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
};

export default function Modal({ open, onClose, title, description, children, footer, size = "md" }: ModalProps) {
  const titleId = useId();
  const content = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const focused = document.activeElement as HTMLElement | null;
    const panel = content.current;
    if (!panel?.contains(focused)) panel?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
      if (event.key !== "Tab" || !panel) return;
      const controls = Array.from(panel.querySelectorAll<HTMLElement>("button:enabled, input:enabled, select:enabled, textarea:enabled, a[href]")).filter(el => el.offsetWidth);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
      focused?.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button
        type="button"
        tabIndex={-1} aria-label="إغلاق"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-pointer bg-scrim backdrop-blur-sm animate-fade-in"
      />
      <div
        ref={content} tabIndex={-1} className={`modal-panel relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-background-200 bg-background-50 p-5 shadow-float animate-slide-up sm:rounded-3xl sm:p-6 ${SIZES[size]}`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-heading text-lg font-semibold text-foreground-950">{title}</h2>
            {description ? <p className="mt-1 text-xs leading-5 text-foreground-500">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-background-100 text-foreground-600 transition-colors hover:bg-background-200 hover:text-foreground-950"
          >
            <i className="ri-close-line text-lg" aria-hidden="true" />
          </button>
        </div>
        {children}
        {footer ? <div className="modal-footer mt-6 flex flex-wrap gap-2 sm:justify-end">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}