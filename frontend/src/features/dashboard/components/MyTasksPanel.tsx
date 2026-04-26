import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import type { DashboardRecentInstance } from "@/services/dashboard";
import type { ComplianceInstance } from "@/features/compliance-instances/types";
import { StatusBadge } from "@/features/compliance-instances/components/StatusBadge";
import { complianceInstancesService } from "@/services/complianceInstances";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";

function toRecentShape(row: ComplianceInstance): DashboardRecentInstance {
  return {
    id: row.id,
    due_date: row.due_date,
    status: row.status,
    is_overdue: row.is_overdue,
    compliance_item: row.compliance_item,
  };
}

export function MyTasksPanel({
  companyId,
  userId,
  fallbackRows,
}: {
  companyId: string;
  userId: string | undefined;
  fallbackRows: DashboardRecentInstance[];
}) {
  const assignedQuery = useQuery({
    queryKey: ["dashboard-my-tasks", companyId, userId],
    queryFn: () =>
      complianceInstancesService.list({
        company_id: companyId,
        assigned_user_id: userId,
      }),
    enabled: Boolean(companyId && userId),
  });

  const rows: DashboardRecentInstance[] = (() => {
    const data = assignedQuery.data;
    if (data && data.length > 0) return data.slice(0, 6).map(toRecentShape);
    return fallbackRows.slice(0, 5);
  })();

  return (
    <Card className="rounded-xl border border-neutral-200 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">My tasks</CardTitle>
        <CardDescription>
          Assigned to you when available; otherwise recently updated instances in this company.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {assignedQuery.isLoading ? (
          <p className="text-sm text-neutral-500">Loading your tasks…</p>
        ) : rows.length === 0 ? (
          <EmptyState title="No tasks yet" description="Assignments will appear here when templates point to you." />
        ) : (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-neutral-100 bg-neutral-50/60 px-3 py-2"
              >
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
      </CardContent>
    </Card>
  );
}
