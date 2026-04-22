import { Link } from "react-router-dom";

import type { DashboardRecentInstance } from "@/services/dashboard";
import { StatusBadge } from "@/features/compliance-instances/components/StatusBadge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { TableWrap, TBody, TD, TH, THead, TR } from "@/shared/ui/table";
import { cn } from "@/lib/utils";

function formatDue(dueIso: string): string {
  const d = new Date(dueIso);
  if (Number.isNaN(d.valueOf())) return dueIso;
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function utcDayStartMs(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function urgencyLabel(row: DashboardRecentInstance): string {
  if (row.is_overdue) return "Overdue";
  const dueMs = utcDayStartMs(new Date(row.due_date));
  const todayMs = utcDayStartMs(new Date());
  if (dueMs === todayMs) return "Due today";
  return "Due this week";
}

function urgencyTone(label: string): string {
  if (label === "Overdue") return "border-red-200 bg-red-50 text-red-900";
  if (label === "Due today") return "border-amber-200 bg-amber-50 text-amber-950";
  return "border-neutral-200 bg-neutral-100 text-neutral-800";
}

export function UrgentInstancesTable({ rows }: { rows: DashboardRecentInstance[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
        <CardDescription>
          Overdue first, then due today, then later this week. Open an instance to update status or attach evidence.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing urgent in this window"
            description="You are caught up for the selected company and horizon."
          />
        ) : (
          <TableWrap>
            <THead>
              <tr>
                <TH>Priority</TH>
                <TH>Item</TH>
                <TH>Due</TH>
                <TH>Status</TH>
                <TH align="right">Action</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => {
                const label = urgencyLabel(r);
                return (
                  <TR
                    key={r.id}
                    className={cn(r.is_overdue && "bg-amber-50/40 hover:bg-amber-50/70")}
                  >
                    <TD>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-none",
                          urgencyTone(label),
                        )}
                      >
                        {label}
                      </span>
                    </TD>
                    <TD>
                      <div className="font-medium text-neutral-900">{r.compliance_item.title}</div>
                      <div className="mt-0.5 text-xs text-neutral-500">
                        {r.compliance_item.company?.name ??
                          (r.compliance_item.company_id ? `${r.compliance_item.company_id.slice(0, 8)}…` : "—")}
                      </div>
                    </TD>
                    <TD className="whitespace-nowrap text-neutral-600 tabular-nums">{formatDue(r.due_date)}</TD>
                    <TD>
                      <StatusBadge status={r.status} showLateHint={r.is_overdue && r.status !== "overdue"} />
                    </TD>
                    <TD align="right">
                      <Button size="sm" variant="outline" className="border-neutral-200" asChild>
                        <Link to={`/instances/${r.id}`}>Open</Link>
                      </Button>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </TableWrap>
        )}
      </CardContent>
    </Card>
  );
}
