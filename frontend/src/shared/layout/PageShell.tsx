import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function PageShell({
  children,
  className,
  density = "default",
}: {
  children: ReactNode;
  className?: string;
  /** comfortable = tighter vertical rhythm for data-heavy pages */
  density?: "default" | "comfortable";
}) {
  return (
    <div className={cn(density === "comfortable" ? "space-y-4" : "space-y-6", className)}>{children}</div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className,
  density = "default",
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  density?: "default" | "comfortable";
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 border-b border-neutral-200 sm:flex-row sm:items-start sm:justify-between",
        density === "comfortable" ? "pb-4" : "pb-6",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <h1 className="text-lg font-semibold tracking-tight text-neutral-900 sm:text-xl">{title}</h1>
        {description ? (
          <p className="max-w-3xl text-sm leading-relaxed text-neutral-600">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
