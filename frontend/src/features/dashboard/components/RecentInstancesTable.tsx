import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

import type { DashboardRecentInstance } from "@/services/dashboard";
import { StatusBadge } from "@/features/compliance-instances/components/StatusBadge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { TableWrap, TBody, TD, TH, THead, TR } from "@/shared/ui/table";

function formatDue(dueIso: string): string {
  const d = new Date(dueIso);
  if (Number.isNaN(d.valueOf())) return dueIso;
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function RecentInstancesTable({ rows }: { rows: DashboardRecentInstance[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle>Recently updated</CardTitle>
          <CardDescription>Instances with the latest movement.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="px-0 pt-0 sm:px-0">
        {rows.length === 0 ? (
          <div className="px-4 pb-4">
            <EmptyState
              title="Nothing to show yet"
              description="When instances are created or status changes, they will appear here for quick access."
            />
          </div>
        ) : (
          <TableWrap className="mx-4 rounded-xl border-neutral-200 shadow-none sm:mx-4">
            <THead>
              <tr>
                <TH className="pl-4">Item</TH>
                <TH>Due</TH>
                <TH>Status</TH>
                <TH align="right" className="pr-4">
                  <span className="sr-only">Actions</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD className="pl-4">
                    <div className="font-bold text-neutral-900">{r.compliance_item.title}</div>
                    <div className="mt-1 text-xs capitalize text-slate-500">{r.compliance_item.frequency}</div>
                  </TD>
                  <TD className="whitespace-nowrap text-neutral-600 tabular-nums">{formatDue(r.due_date)}</TD>
                  <TD className="align-middle">
                    <div className="flex items-center">
                      <StatusBadge status={r.status} showLateHint={r.is_overdue && r.status !== "overdue"} />
                    </div>
                  </TD>
                  <TD align="right" className="pr-4">
                    <Button size="sm" variant="outline" className="border-neutral-200" asChild>
                      <Link to={`/instances/${r.id}`}>Open</Link>
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableWrap>
        )}
      </CardContent>
      {rows.length > 0 ? (
        <CardFooter className="justify-end border-t border-neutral-100 px-4 py-3">
          <Button size="sm" variant="ghost" className="text-neutral-700" asChild>
            <Link to="/instances">
              View all instances
              <ChevronRight className="size-4" />
            </Link>
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}
