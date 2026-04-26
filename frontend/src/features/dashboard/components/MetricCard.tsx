import { Link } from "react-router-dom";
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, LayoutGrid } from "lucide-react";

import { cn } from "@/lib/utils";
import { Card } from "@/shared/ui/card";

export function MetricCard({
  title,
  value,
  tone = "neutral",
  hint,
  to,
  trend,
}: {
  title: string;
  value: number | string;
  tone?: "neutral" | "danger" | "warning" | "info" | "success" | "muted";
  hint?: string;
  /** When set, entire card navigates (e.g. filtered instances). */
  to?: string;
  /** Short trend line, e.g. "+2 vs prior week". */
  trend?: string | null;
}) {
  const valueClass =
    tone === "danger"
      ? "text-red-700"
      : tone === "warning"
        ? "text-amber-800"
        : tone === "info"
          ? "text-sky-900"
          : tone === "success"
            ? "text-emerald-800"
            : tone === "muted"
              ? "text-neutral-600"
              : "text-neutral-900";

  const iconWrap =
    tone === "danger"
      ? "border-red-100 bg-red-50 text-red-700"
      : tone === "warning"
        ? "border-amber-100 bg-amber-50 text-amber-800"
        : tone === "info"
          ? "border-sky-100 bg-sky-50 text-sky-700"
          : tone === "success"
            ? "border-emerald-100 bg-emerald-50 text-emerald-700"
            : tone === "muted"
              ? "border-neutral-200 bg-neutral-100 text-neutral-600"
              : "border-neutral-200 bg-neutral-50 text-neutral-600";

  const Icon =
    tone === "danger"
      ? AlertTriangle
      : tone === "warning"
        ? CalendarClock
        : tone === "info"
          ? ClipboardList
          : tone === "success" || tone === "muted"
            ? CheckCircle2
            : LayoutGrid;

  const body = (
    <Card
      className={cn(
        "flex h-full min-h-[132px] flex-col overflow-hidden shadow-sm ring-1 ring-black/[0.03]",
        to && "cursor-pointer transition-shadow hover:shadow-md hover:ring-neutral-200/80",
      )}
    >
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{title}</span>
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl border shadow-sm",
              iconWrap,
            )}
            aria-hidden
          >
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
        </div>
        <div className={cn("mt-3 text-2xl font-bold tabular-nums tracking-tight sm:text-3xl", valueClass)}>{value}</div>
        {trend ? <p className="mt-1 text-[11px] font-medium text-neutral-500">{trend}</p> : null}
        {hint ? <p className="mt-auto pt-2 text-[11px] font-medium leading-snug text-neutral-500">{hint}</p> : null}
      </div>
    </Card>
  );

  if (to) {
    return (
      <Link to={to} className="block h-full rounded-xl no-underline outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/15">
        {body}
      </Link>
    );
  }

  return body;
}
