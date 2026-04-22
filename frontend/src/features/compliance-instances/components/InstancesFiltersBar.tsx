import type { Company } from "@/features/companies/types";
import type { ComplianceStatus } from "../types";
import { fieldLabel, fieldSelect } from "@/lib/form-classes";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export function InstancesFiltersBar({
  companies,
  companyScope,
  onCompanyScopeChange,
  status,
  onStatusChange,
}: {
  companies: Company[];
  companyScope: string | "all";
  onCompanyScopeChange: (id: string | "all") => void;
  status: ComplianceStatus | "all";
  onStatusChange: (s: ComplianceStatus | "all") => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Filters</CardTitle>
        <CardDescription>Narrow deadlines by organization and workflow state.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 pt-0 md:grid-cols-2">
        <div className="space-y-1.5">
          <label className={fieldLabel} htmlFor="filter-company">
            Company
          </label>
          <select
            id="filter-company"
            className={fieldSelect}
            value={companyScope}
            onChange={(e) => {
              const v = e.target.value;
              onCompanyScopeChange(v === "all" ? "all" : v);
            }}
            disabled={companies.length === 0}
          >
            <option value="all">All companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className={fieldLabel} htmlFor="filter-status">
            Instance status
          </label>
          <select
            id="filter-status"
            className={fieldSelect}
            value={status}
            onChange={(e) => onStatusChange(e.target.value as ComplianceStatus | "all")}
          >
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In progress</option>
            <option value="submitted">Submitted</option>
            <option value="verified">Verified</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>
      </CardContent>
    </Card>
  );
}
