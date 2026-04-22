import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/features/auth/supabaseClient";
import { CompanySwitcher } from "@/features/companies/CompanySwitcher";
import { clearActiveCompanyId, getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import { companiesService } from "@/services/companies";
import { dashboardService } from "@/services/dashboard";
import { toApiError } from "@/services/http";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";
import { MetricCard } from "./components/MetricCard";
import { RecentActivityTable } from "./components/RecentActivityTable";
import { RecentInstancesTable } from "./components/RecentInstancesTable";
import { UrgentInstancesTable } from "./components/UrgentInstancesTable";

export function DashboardPage() {
  const [email, setEmail] = useState<string>("");
  const [activeCompanyId, setActiveCompanyIdState] = useState<string | null>(getActiveCompanyId());

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? "");
    });
  }, []);

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });

  const companies = companiesQuery.data ?? [];
  const resolvedActiveCompanyId = useMemo(() => {
    if (!companies.length) return null;
    if (activeCompanyId && companies.some((c) => c.id === activeCompanyId)) return activeCompanyId;
    return companies[0].id;
  }, [companies, activeCompanyId]);

  useEffect(() => {
    if (resolvedActiveCompanyId) {
      setActiveCompanyIdState(resolvedActiveCompanyId);
      setActiveCompanyId(resolvedActiveCompanyId);
    } else {
      clearActiveCompanyId();
      setActiveCompanyIdState(null);
    }
  }, [resolvedActiveCompanyId]);

  const summaryQuery = useQuery({
    queryKey: ["dashboard-summary", resolvedActiveCompanyId],
    queryFn: () => dashboardService.summary(resolvedActiveCompanyId ?? undefined),
    enabled: !!resolvedActiveCompanyId,
  });

  return (
    <PageShell density="comfortable">
      <PageHeader
        density="comfortable"
        title="Compliance dashboard"
        description={`Signed in as ${email || "—"}. Prioritize overdue work, today’s deadlines, and movement on templates and instances.`}
        actions={
          <>
            {resolvedActiveCompanyId && companies.length > 0 && (
              <CompanySwitcher
                companies={companies}
                activeCompanyId={resolvedActiveCompanyId}
                onChange={(id) => {
                  setActiveCompanyIdState(id);
                  setActiveCompanyId(id);
                }}
              />
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to="/compliance-items">Templates</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/instances">Instances</Link>
            </Button>
          </>
        }
      />

      {companiesQuery.isLoading && (
        <Card>
          <CardContent className="py-8 text-sm text-slate-600">Loading companies…</CardContent>
        </Card>
      )}

      {!companiesQuery.isLoading && companiesQuery.isError && (
        <Card>
          <CardHeader>
            <CardTitle>Couldn’t load companies</CardTitle>
            <CardDescription>{toApiError(companiesQuery.error).message}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {!companiesQuery.isLoading && companies.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>No companies yet</CardTitle>
            <CardDescription>Create a company, then add compliance items to generate deadlines.</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button asChild>
              <Link to="/companies">Go to companies</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {resolvedActiveCompanyId && (
        <>
          {summaryQuery.isLoading && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <MetricCard title="Overdue" value="—" tone="danger" hint="Loading…" />
                <MetricCard title="Due today" value="—" tone="warning" hint="Loading…" />
                <MetricCard title="Due this week" value="—" tone="info" hint="Loading…" />
                <MetricCard title="Upcoming" value="—" hint="Loading…" />
              </div>
              <Card>
                <CardContent className="py-8 text-sm text-slate-600">Loading dashboard data…</CardContent>
              </Card>
            </>
          )}

          {summaryQuery.isError && (
            <PageBanner variant="error">{toApiError(summaryQuery.error).message}</PageBanner>
          )}

          {summaryQuery.data && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <MetricCard
                  title="Overdue"
                  value={summaryQuery.data.overdue_count}
                  tone="danger"
                  hint="Past due with open work (pending / in progress / overdue)."
                />
                <MetricCard
                  title="Due today"
                  value={summaryQuery.data.due_today_count}
                  tone="warning"
                  hint="Deadlines today (UTC) still open."
                />
                <MetricCard
                  title="Due this week"
                  value={summaryQuery.data.due_this_week_count}
                  tone="info"
                  hint="Rest of this ISO week after today."
                />
                <MetricCard
                  title="Upcoming"
                  value={summaryQuery.data.upcoming_count}
                  hint="Next 30 days after this week (UTC horizon)."
                />
              </div>

              <UrgentInstancesTable rows={summaryQuery.data.urgent_instances} />

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
                <RecentInstancesTable rows={summaryQuery.data.recent_instances} />
                <RecentActivityTable rows={summaryQuery.data.recent_activity} />
              </div>
            </>
          )}
        </>
      )}
    </PageShell>
  );
}
