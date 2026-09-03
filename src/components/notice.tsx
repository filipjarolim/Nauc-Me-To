import type { ReactNode } from "react";

import { SketchVpn } from "@/components/sketches";
import { cn } from "@/lib/utils";

export function Notice({
  title,
  children,
  variant = "plain",
}: {
  title: string;
  children: ReactNode;
  variant?: "plain" | "network";
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-4 rounded-md border px-4 py-4",
        variant === "network"
          ? "border-foreground/20 bg-card"
          : "border-destructive/25 bg-card",
      )}
    >
      {variant === "network" ? (
        <SketchVpn className="mt-0.5 hidden h-16 w-24 shrink-0 text-foreground sm:block" />
      ) : null}
      <div className="min-w-0 flex-1 grid gap-1.5">
        <p className="font-heading text-lg tracking-tight">{title}</p>
        <div className="text-sm leading-6 text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}
