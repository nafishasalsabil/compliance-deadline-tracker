import { Link } from "react-router-dom";

import type { ComplianceItem } from "../types";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { TableWrap, TBody, TD, TH, THead, TR } from "@/shared/ui/table";

function scheduleText(it: ComplianceItem): string {
  if (it.frequency === "custom") return it.custom_interval_days ? `Every ${it.custom_interval_days} days` : "Custom";
  if (it.frequency === "yearly") {
    return it.day_of_month && it.month_of_year
      ? `Day ${it.day_of_month}, month ${it.month_of_year}`
      : "Yearly";
  }
  return it.day_of_month ? `Day ${it.day_of_month} of month` : it.frequency;
}

export function ComplianceItemsTable({
  items,
  busyItemId,
  onEdit,
  onDeactivate,
  onDelete,
  onCreateTemplate,
  inviteHref,
}: {
  items: ComplianceItem[];
  busyItemId: string | null;
  onEdit: (item: ComplianceItem) => void;
  onDeactivate: (item: ComplianceItem) => void;
  onDelete: (item: ComplianceItem) => void;
  onCreateTemplate?: () => void;
  inviteHref?: string | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Templates</CardTitle>
        <CardDescription>Recurring definitions that generate compliance instances.</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {items.length === 0 ? (
          <EmptyState
            title="No templates in this view"
            description="Create a compliance template to generate recurring deadlines, then generate instances for your team."
            actions={
              <>
                {onCreateTemplate ? (
                  <Button size="sm" onClick={onCreateTemplate}>
                    Create template
                  </Button>
                ) : null}
                <Button asChild size="sm" variant="outline" className="border-neutral-200">
                  <Link to="/instances">View instances</Link>
                </Button>
                {inviteHref ? (
                  <Button asChild size="sm" variant="outline" className="border-neutral-200">
                    <Link to={inviteHref}>Invite team</Link>
                  </Button>
                ) : null}
              </>
            }
          />
        ) : (
          <TableWrap>
            <THead>
              <tr>
                <TH>Title</TH>
                <TH>Schedule</TH>
                <TH>Status</TH>
                <TH align="right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {items.map((it) => {
                const busy = busyItemId === it.id;
                return (
                  <TR key={it.id}>
                    <TD>
                      <div className="font-medium text-slate-900">{it.title}</div>
                      <div className="mt-0.5 font-mono text-xs text-slate-500">{it.id.slice(0, 8)}…</div>
                    </TD>
                    <TD>
                      <div className="font-medium capitalize text-slate-800">{it.frequency}</div>
                      <div className="text-xs text-slate-600">{scheduleText(it)}</div>
                    </TD>
                    <TD>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          it.is_active
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        {it.is_active ? "Active" : "Inactive"}
                      </span>
                    </TD>
                    <TD align="right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => onEdit(it)}>
                          Edit
                        </Button>
                        {it.is_active && (
                          <Button variant="outline" size="sm" disabled={busy} onClick={() => onDeactivate(it)}>
                            Deactivate
                          </Button>
                        )}
                        <Button variant="destructive" size="sm" disabled={busy} onClick={() => onDelete(it)}>
                          Delete
                        </Button>
                      </div>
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
