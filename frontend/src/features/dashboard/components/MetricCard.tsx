import { AlertTriangle, ArrowUpRight, CalendarClock, CalendarRange } from "lucide-react";

import { cn } from "@/lib/utils";
import { Card } from "@/shared/ui/card";

export function MetricCard({
  title,
  value,
  tone = "neutral",
  hint,
}: {
  title: string;
  value: number | string;
  tone?: "neutral" | "danger" | "warning" | "info";
  hint?: string;
}) {
  const valueClass =
    tone === "danger"
      ? "text-red-700"
      : tone === "warning"
        ? "text-amber-800"
        : tone === "info"
          ? "text-neutral-900"
          : "text-neutral-900";

  const iconWrap =
    tone === "danger"
      ? "border-red-100 bg-red-50 text-red-700"
      : tone === "warning"
        ? "border-amber-100 bg-amber-50 text-amber-800"
        : tone === "info"
          ? "border-neutral-200 bg-neutral-50 text-neutral-600"
          : "border-neutral-200 bg-neutral-50 text-neutral-600";

  const Icon =
    tone === "danger" ? AlertTriangle : tone === "warning" ? CalendarClock : tone === "info" ? CalendarRange : ArrowUpRight;

  return (
    <Card className="flex h-full min-h-[128px] flex-col overflow-hidden shadow-sm">
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{title}</span>
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg border",
              iconWrap,
            )}
            aria-hidden
          >
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
        </div>
        <div className={cn("mt-3 text-2xl font-semibold tabular-nums tracking-tight", valueClass)}>{value}</div>
        {hint ? <p className="mt-auto pt-3 text-xs leading-snug text-neutral-600">{hint}</p> : null}
      </div>
    </Card>
  );
}
