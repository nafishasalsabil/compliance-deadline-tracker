import type { Company } from "@/features/companies/types";
import type { ComplianceInstance, ComplianceStatus } from "../types";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { TableWrap, TBody, TD, TH, THead, TR } from "@/shared/ui/table";
import { StatusBadge } from "./StatusBadge";

function formatDue(dueIso: string): string {
  const d = new Date(dueIso);
  if (Number.isNaN(d.valueOf())) return dueIso;
  return d.toLocaleString();
}

function companyLabel(row: ComplianceInstance, companies: Company[]): string {
  const n = row.compliance_item?.company?.name;
  if (n) return n;
  const id = row.compliance_item?.company_id ?? "";
  return companies.find((c) => c.id === id)?.name ?? id.slice(0, 8) + "…";
}

const ALLOWED: Record<ComplianceStatus, ComplianceStatus[]> = {
  pending: ["in_progress", "submitted", "overdue"],
  in_progress: ["submitted", "overdue"],
  submitted: ["verified", "in_progress", "overdue"],
  verified: [],
  overdue: ["in_progress", "submitted", "verified"],
};

function canTransition(from: ComplianceStatus, to: ComplianceStatus): boolean {
  return (ALLOWED[from] ?? []).includes(to);
}

export function InstancesTable({
  rows,
  companies,
  busyInstanceId,
  onPatchStatus,
  onOpenDetails,
}: {
  rows: ComplianceInstance[];
  companies: Company[];
  busyInstanceId: string | null;
  onPatchStatus: (instanceId: string, status: ComplianceStatus) => void | Promise<void>;
  onOpenDetails?: (row: ComplianceInstance) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Instances</CardTitle>
        <CardDescription>Update workflow in place or open details for documents and notes.</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {rows.length === 0 ? (
          <EmptyState
            title="No instances match these filters"
            description="Adjust filters or create compliance items to generate deadlines."
          />
        ) : (
          <TableWrap>
            <THead>
              <tr>
                <TH>Company</TH>
                <TH>Item</TH>
                <TH>Due</TH>
                <TH>Status</TH>
                <TH>Overdue</TH>
                <TH align="right">Workflow</TH>
                {onOpenDetails ? <TH align="right">Detail</TH> : null}
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => {
                const busy = busyInstanceId === r.id;
                const rowOverdue = r.is_overdue;
                return (
                  <TR
                    key={r.id}
                    className={rowOverdue ? "bg-amber-50/50 hover:bg-amber-50/80" : undefined}
                  >
                    <TD className="font-medium text-slate-900">{companyLabel(r, companies)}</TD>
                    <TD>
                      <div className="font-medium text-slate-900">{r.compliance_item?.title ?? "—"}</div>
                    </TD>
                    <TD className="whitespace-nowrap text-slate-600">{formatDue(r.due_date)}</TD>
                    <TD>
                      <StatusBadge status={r.status} showLateHint={r.is_overdue && r.status !== "overdue"} />
                    </TD>
                    <TD>
                      {rowOverdue ? (
                        <span className="text-xs font-semibold text-amber-900">Yes</span>
                      ) : (
                        <span className="text-xs text-slate-500">No</span>
                      )}
                    </TD>
                    <TD align="right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || !canTransition(r.status, "in_progress") || r.status === "in_progress"}
                          onClick={() => onPatchStatus(r.id, "in_progress")}
                        >
                          {busy ? "…" : "Progress"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || !canTransition(r.status, "submitted")}
                          onClick={() => onPatchStatus(r.id, "submitted")}
                        >
                          {busy ? "…" : "Submit"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || !canTransition(r.status, "verified")}
                          onClick={() => onPatchStatus(r.id, "verified")}
                        >
                          {busy ? "…" : "Verify"}
                        </Button>
                      </div>
                    </TD>
                    {onOpenDetails ? (
                      <TD align="right">
                        <Button size="sm" variant="secondary" disabled={busy} onClick={() => onOpenDetails(r)}>
                          Details
                        </Button>
                      </TD>
                    ) : null}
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
