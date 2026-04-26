import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-dashed border-neutral-200 bg-neutral-50/70 px-4 py-8 text-center sm:py-9",
        className,
      )}
    >
      <p className="text-sm font-semibold text-neutral-900">{title}</p>
      {description ? <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-neutral-600">{description}</p> : null}
      {actions ? <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}
