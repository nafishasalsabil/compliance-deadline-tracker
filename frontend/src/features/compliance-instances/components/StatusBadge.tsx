import type { ComplianceStatus } from "../types";
import { cn } from "@/lib/utils";

const LABELS: Record<ComplianceStatus, string> = {
  pending: "Pending",
  in_progress: "In progress",
  submitted: "Submitted",
  verified: "Verified",
  overdue: "Overdue",
};

const TONE: Record<ComplianceStatus, string> = {
  overdue: "border-red-200 bg-red-50 text-red-800 ring-1 ring-inset ring-red-200/60",
  verified: "border-emerald-200 bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200/60",
  submitted: "border-blue-200 bg-blue-50 text-blue-800 ring-1 ring-inset ring-blue-200/60",
  in_progress: "border-amber-200 bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200/60",
  pending: "border-slate-200 bg-slate-50 text-slate-800 ring-1 ring-inset ring-slate-200/60",
};

export function StatusBadge({
  status,
  showLateHint,
  className,
}: {
  status: ComplianceStatus;
  showLateHint?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none",
        TONE[status],
        className,
      )}
    >
      <span>{LABELS[status]}</span>
      {showLateHint ? (
        <span className="font-normal text-amber-800" title="Past due">
          · Late
        </span>
      ) : null}
    </span>
  );
}
