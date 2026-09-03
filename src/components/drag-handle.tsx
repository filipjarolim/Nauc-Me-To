import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

export function DragHandle({
  label = "Přesunout",
  disabled = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors",
        disabled
          ? "cursor-default opacity-30"
          : "cursor-grab touch-none hover:bg-muted hover:text-foreground active:cursor-grabbing",
        className,
      )}
      {...props}
    >
      <DragGrip />
    </button>
  );
}

export function DragGrip({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 12 18"
      width="12"
      height="18"
      className={className}
      aria-hidden
    >
      <circle cx="3" cy="3" r="1.5" fill="currentColor" />
      <circle cx="9" cy="3" r="1.5" fill="currentColor" />
      <circle cx="3" cy="9" r="1.5" fill="currentColor" />
      <circle cx="9" cy="9" r="1.5" fill="currentColor" />
      <circle cx="3" cy="15" r="1.5" fill="currentColor" />
      <circle cx="9" cy="15" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function DragGhost({
  x,
  y,
  children,
}: {
  x: number;
  y: number;
  children: ReactNode;
}) {
  return (
    <div
      className="pointer-events-none fixed z-50 max-w-xs truncate rounded-md border border-border bg-background px-3 py-2 text-sm shadow-md"
      style={{
        left: x,
        top: y,
        transform: "translate(14px, -50%)",
      }}
    >
      {children}
    </div>
  );
}
