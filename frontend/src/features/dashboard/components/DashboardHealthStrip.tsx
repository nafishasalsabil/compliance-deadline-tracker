import type { DashboardRangeMode } from "@/features/dashboard/dashboardBounds";

export function DashboardHealthStrip({
  range,
  overdueCount,
  verifiedThis,
  verifiedPrev,
}: {
  range: DashboardRangeMode;
  overdueCount: number;
  verifiedThis: number;
  verifiedPrev: number;
}) {
  const denom = Math.max(1, verifiedThis + overdueCount);
  const completionPct = Math.round((verifiedThis / denom) * 100);
  const verifiedDelta = verifiedThis - verifiedPrev;
  const rangeLabel = range === "week" ? "week" : range === "month" ? "month" : range === "quarter" ? "quarter" : "year";

  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50/80 px-4 py-3 text-sm text-neutral-700 shadow-sm">
      <span className="font-medium text-neutral-900">Health · </span>
      <span className="text-neutral-600">
        Overdue backlog <span className="font-semibold tabular-nums text-neutral-900">{overdueCount}</span>
        {verifiedDelta !== 0 ? (
          <>
            {" "}
            · Verified this {rangeLabel}{" "}
            <span className={verifiedDelta > 0 ? "font-semibold text-emerald-700" : "font-semibold text-amber-800"}>
              {verifiedDelta > 0 ? "+" : ""}
              {verifiedDelta}
            </span>{" "}
            vs prior {rangeLabel}
          </>
        ) : null}
        {" · "}
        Resolution focus ~<span className="font-semibold tabular-nums text-neutral-900">{completionPct}%</span>{" "}
        verified vs open + verified this view
      </span>
    </div>
  );
}
