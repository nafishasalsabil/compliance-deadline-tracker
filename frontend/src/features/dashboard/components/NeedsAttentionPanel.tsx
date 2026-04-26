import { Link } from "react-router-dom";

import type { DashboardRecentInstance } from "@/services/dashboard";
import { StatusBadge } from "@/features/compliance-instances/components/StatusBadge";
import { parseDueKey, dateKeyLocal } from "@/features/dashboard/dashboardBounds";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { cn } from "@/lib/utils";

function isOpen(s: DashboardRecentInstance["status"]): boolean {
  return s === "pending" || s === "in_progress" || s === "overdue";
}

function bucket(row: DashboardRecentInstance, todayKey: string): "overdue" | "today" | "review" | null {
  if (row.status === "submitted") return "review";
  const dk = parseDueKey(row.due_date);
  if (row.is_overdue || row.status === "overdue" || (dk < todayKey && isOpen(row.status))) return "overdue";
  if (dk === todayKey && row.status !== "verified") return "today";
  return null;
}

function GroupBlock({
  title,
  tone,
  rows,
}: {
  title: string;
  tone: "danger" | "warning" | "info";
  rows: DashboardRecentInstance[];
}) {
  const toneBar =
    tone === "danger" ? "bg-red-500" : tone === "warning" ? "bg-amber-500" : "bg-sky-500";

  return (
    <div className="min-w-0 rounded-xl border border-neutral-200 bg-white p-3 shadow-sm">
      <div className="flex items-center gap-2">
        <span className={cn("size-2 shrink-0 rounded-full", toneBar)} aria-hidden />
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-600">{title}</h3>
        <span className="ml-auto text-xs tabular-nums text-neutral-500">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs text-neutral-500">None right now.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-2 rounded-lg border border-neutral-100 bg-neutral-50/60 px-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-neutral-900">{r.compliance_item.title}</p>
                <div className="mt-1">
                  <StatusBadge status={r.status} showLateHint={r.is_overdue && r.status !== "overdue"} />
                </div>
              </div>
              <Button size="sm" variant="outline" className="shrink-0 border-neutral-200" asChild>
                <Link to={`/instances/${r.id}`}>Open</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NeedsAttentionPanel({ rows }: { rows: DashboardRecentInstance[] }) {
  const todayKey = dateKeyLocal(new Date());
  const overdue: DashboardRecentInstance[] = [];
  const today: DashboardRecentInstance[] = [];
  const review: DashboardRecentInstance[] = [];
  const seen = new Set<string>();

  for (const r of rows) {
    if (seen.has(r.id)) continue;
    const b = bucket(r, todayKey);
    if (b === "overdue") {
      overdue.push(r);
      seen.add(r.id);
    } else if (b === "today") {
      today.push(r);
      seen.add(r.id);
    } else if (b === "review") {
      review.push(r);
      seen.add(r.id);
    }
  }

  return (
    <Card className="rounded-xl border border-neutral-200 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Needs attention</CardTitle>
        <CardDescription>Overdue, due today, and pending review — up to three each.</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-3 pt-0 sm:grid-cols-3">
        <GroupBlock title="Overdue" tone="danger" rows={overdue.slice(0, 3)} />
        <GroupBlock title="Due today" tone="warning" rows={today.slice(0, 3)} />
        <GroupBlock title="Pending review" tone="info" rows={review.slice(0, 3)} />
      </CardContent>
    </Card>
  );
}
