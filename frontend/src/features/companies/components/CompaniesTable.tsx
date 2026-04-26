import type { Company } from "../types";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { TableWrap, TBody, TD, TH, THead, TR } from "@/shared/ui/table";

function formatCreatedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return iso;
  return d.toLocaleString();
}

export function CompaniesTable({
  companies,
  activeCompanyId,
  canManageCompanies,
  onSetActive,
  onEdit,
  onDelete,
  busyCompanyId,
}: {
  companies: Company[];
  activeCompanyId: string | null;
  canManageCompanies: boolean;
  onSetActive: (companyId: string) => void;
  onEdit: (company: Company) => void;
  onDelete: (company: Company) => void;
  busyCompanyId: string | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Directory</CardTitle>
        <CardDescription>Set which company is active for the rest of the app.</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {companies.length === 0 ? (
          <EmptyState title="No companies yet" description="Create a company to start tracking compliance." />
        ) : (
          <TableWrap>
            <THead>
              <tr>
                <TH>Name</TH>
                <TH>Created</TH>
                <TH align="right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {companies.map((c) => {
                const isActive = c.id === activeCompanyId;
                const isBusy = busyCompanyId === c.id;
                return (
                  <TR key={c.id}>
                    <TD>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-medium text-slate-900">{c.name}</div>
                        {isActive && (
                          <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-slate-500">{c.id.slice(0, 8)}…</div>
                    </TD>
                    <TD className="whitespace-nowrap text-slate-600">{formatCreatedAt(c.created_at)}</TD>
                    <TD align="right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {canManageCompanies ? (
                          <>
                            <Button variant="outline" size="sm" disabled={isBusy} onClick={() => onSetActive(c.id)}>
                              Set active
                            </Button>
                            <Button variant="outline" size="sm" disabled={isBusy} onClick={() => onEdit(c)}>
                              Edit
                            </Button>
                            <Button variant="destructive" size="sm" disabled={isBusy} onClick={() => onDelete(c)}>
                              Delete
                            </Button>
                          </>
                        ) : null}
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
