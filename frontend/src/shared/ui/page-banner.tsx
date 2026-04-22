import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function PageBanner({
  variant,
  children,
  className,
}: {
  variant: "success" | "error" | "neutral";
  children: ReactNode;
  className?: string;
}) {
  const styles =
    variant === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : variant === "error"
        ? "border-red-200 bg-red-50 text-red-800"
        : "border-neutral-200 bg-neutral-50 text-neutral-800";

  return (
    <div role="status" className={cn("rounded-xl border px-4 py-3 text-sm", styles, className)}>
      {children}
    </div>
  );
}
