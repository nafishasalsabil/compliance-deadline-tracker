import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { getCurrentUser } from "@/features/auth/currentUser";
import { useAuth } from "@/features/auth/AuthProvider";
import { CompanySwitcher } from "@/features/companies/CompanySwitcher";
import { clearActiveCompanyId, getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import { companiesService } from "@/services/companies";
import { complianceItemsService } from "@/services/complianceItems";
import { complianceInstancesService } from "@/services/complianceInstances";
import { dashboardService } from "@/services/dashboard";
import { toApiError } from "@/services/http";
import { PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";
import { getDashboardBounds, type DashboardRangeMode } from "@/features/dashboard/dashboardBounds";
import { CalendarPeek } from "./components/CalendarPeek";
import { DashboardHealthStrip } from "./components/DashboardHealthStrip";
import { MetricCard } from "./components/MetricCard";
import { MyTasksPanel } from "./components/MyTasksPanel";
import { NeedsAttentionPanel } from "./components/NeedsAttentionPanel";
import { RecentActivityTable } from "./components/RecentActivityTable";
import { DashboardOnboarding } from "./components/DashboardOnboarding";
import { WorkloadTrendChart } from "./components/WorkloadTrendChart";

const PASSWORD_SETUP_FLAG = "needs_password_setup";

function displayNameFromUser(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null | undefined): string {
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const fullName = typeof meta.full_name === "string" ? meta.full_name : null;
  if (fullName && fullName.trim()) return fullName.trim();
  const email = user?.email ?? null;
  if (email) return email.split("@")[0] ?? email;
  return "there";
}

function inRange(iso: string, start: Date, end: Date): boolean {
  const t = new Date(iso).getTime();
  return t >= start.getTime() && t <= end.getTime();
}

function formatTrend(delta: number, range: DashboardRangeMode): string {
  const label = range === "week" ? "week" : range === "month" ? "month" : range === "quarter" ? "quarter" : "year";
  if (delta === 0) return `0 vs prior ${label}`;
  return `${delta > 0 ? "+" : ""}${delta} vs prior ${label}`;
}

export function DashboardPage() {
  const queryClient = useQueryClient();
  const [userDisplayName, setUserDisplayName] = useState<string>("there");
  const [activeCompanyId, setActiveCompanyIdState] = useState<string | null>(getActiveCompanyId());
  const [range, setRange] = useState<DashboardRangeMode>("week");
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(() => (Math.floor(new Date().getMonth() / 3) + 1) as 1 | 2 | 3 | 4);
  const [trendDays, setTrendDays] = useState<30 | 90>(30);
  const { me, isMeLoading } = useAuth();
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);

  useEffect(() => {
    getCurrentUser().then((user) => setUserDisplayName(displayNameFromUser(user)));
  }, []);

  useEffect(() => {
    try {
      setNeedsPasswordSetup(window.localStorage.getItem(PASSWORD_SETUP_FLAG) === "1");
    } catch {
      setNeedsPasswordSetup(false);
    }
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

  const activeCompanyRole = useMemo(() => {
    if (me?.is_platform_admin) return "platform_admin";
    if (!resolvedActiveCompanyId) return null;
    return companies.find((c) => c.id === resolvedActiveCompanyId)?.current_user_role ?? null;
  }, [companies, me?.is_platform_admin, resolvedActiveCompanyId]);

  const canManageInvites = activeCompanyRole === "admin" || activeCompanyRole === "platform_admin";

  const onboardingTemplatesQuery = useQuery({
    queryKey: ["onboarding-templates", resolvedActiveCompanyId],
    queryFn: () =>
      complianceItemsService.list({
        company_id: resolvedActiveCompanyId!,
        is_active: true,
      }),
    enabled: !!resolvedActiveCompanyId,
  });

  const onboardingInstancesCountQuery = useQuery({
    queryKey: ["onboarding-instances-count", resolvedActiveCompanyId],
    queryFn: async () => {
      const rows = await complianceInstancesService.list({
        company_id: resolvedActiveCompanyId!,
      });
      return rows.length;
    },
    enabled: !!resolvedActiveCompanyId,
  });

  const onboardingMembersQuery = useQuery({
    queryKey: ["company-members", resolvedActiveCompanyId],
    queryFn: () => companiesService.listMembers(resolvedActiveCompanyId!),
    enabled: !!resolvedActiveCompanyId && canManageInvites,
  });

  const hasTemplate = (onboardingTemplatesQuery.data?.length ?? 0) > 0;
  const hasInstances = (onboardingInstancesCountQuery.data ?? 0) > 0;

  const inviteDone = useMemo(() => {
    if (!canManageInvites) return true;
    if (!onboardingMembersQuery.isFetched) return false;
    const rows = onboardingMembersQuery.data ?? [];
    const invited = rows.filter((m) => m.status === "invited").length;
    const active = rows.filter((m) => m.status === "active").length;
    return invited > 0 || active > 1;
  }, [canManageInvites, onboardingMembersQuery.data, onboardingMembersQuery.isFetched]);

  const showOnboarding =
    !!resolvedActiveCompanyId &&
    onboardingTemplatesQuery.isFetched &&
    onboardingInstancesCountQuery.isFetched &&
    (!hasTemplate || !hasInstances);

  useEffect(() => {
    if (resolvedActiveCompanyId) {
      setActiveCompanyIdState(resolvedActiveCompanyId);
      setActiveCompanyId(resolvedActiveCompanyId);
    } else {
      clearActiveCompanyId();
      setActiveCompanyIdState(null);
    }
  }, [resolvedActiveCompanyId]);

  const bounds = useMemo(() => getDashboardBounds(range, new Date(), range === "quarter" ? { quarter } : undefined), [range, quarter]);

  const summaryQuery = useQuery({
    queryKey: ["dashboard-summary", resolvedActiveCompanyId],
    queryFn: () => dashboardService.summary(resolvedActiveCompanyId ?? undefined),
    enabled: !!resolvedActiveCompanyId,
  });

  const trendsQuery = useQuery({
    queryKey: ["dashboard-trends", resolvedActiveCompanyId, trendDays],
    queryFn: () => dashboardService.trends(resolvedActiveCompanyId ?? undefined, trendDays),
    enabled: !!resolvedActiveCompanyId,
  });

  const verifiedThisQuery = useQuery({
    queryKey: ["dashboard-verified-this", resolvedActiveCompanyId, range],
    queryFn: () =>
      complianceInstancesService.list({
        company_id: resolvedActiveCompanyId!,
        status: "verified",
        due_after: bounds.thisStart.toISOString(),
        due_before: bounds.thisEnd.toISOString(),
      }),
    enabled: !!resolvedActiveCompanyId,
  });

  const verifiedPrevQuery = useQuery({
    queryKey: ["dashboard-verified-prev", resolvedActiveCompanyId, range],
    queryFn: () =>
      complianceInstancesService.list({
        company_id: resolvedActiveCompanyId!,
        status: "verified",
        due_after: bounds.prevStart.toISOString(),
        due_before: bounds.prevEnd.toISOString(),
      }),
    enabled: !!resolvedActiveCompanyId,
  });

  const submittedQuery = useQuery({
    queryKey: ["dashboard-submitted", resolvedActiveCompanyId],
    queryFn: () =>
      complianceInstancesService.list({
        company_id: resolvedActiveCompanyId!,
        status: "submitted",
      }),
    enabled: !!resolvedActiveCompanyId,
  });

  const activeCompanyName = useMemo(() => {
    if (!resolvedActiveCompanyId) return "your company";
    return companies.find((c) => c.id === resolvedActiveCompanyId)?.name ?? "your company";
  }, [companies, resolvedActiveCompanyId]);

  const verifiedThis = verifiedThisQuery.data?.length ?? 0;
  const verifiedPrev = verifiedPrevQuery.data?.length ?? 0;
  const pendingReview = summaryQuery.data?.submitted_pending_review_count ?? (submittedQuery.data?.length ?? 0);

  const pendingThis = useMemo(() => {
    const rows = submittedQuery.data ?? [];
    return rows.filter((r) => inRange(r.updated_at, bounds.thisStart, bounds.thisEnd)).length;
  }, [submittedQuery.data, bounds.thisStart, bounds.thisEnd]);

  const pendingPrev = useMemo(() => {
    const rows = submittedQuery.data ?? [];
    return rows.filter((r) => inRange(r.updated_at, bounds.prevStart, bounds.prevEnd)).length;
  }, [submittedQuery.data, bounds.prevStart, bounds.prevEnd]);

  const instancesBase = resolvedActiveCompanyId
    ? `/instances?company_id=${encodeURIComponent(resolvedActiveCompanyId)}`
    : "/instances";

  return (
    <PageShell density="comfortable" className="mx-auto w-full max-w-6xl min-w-0 space-y-5">
      <header className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">
            Welcome back, {userDisplayName} 👋
          </h1>
          <p className="text-sm leading-snug text-neutral-600">
            Decisions for <span className="font-medium text-neutral-800">{activeCompanyName}</span>
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:items-end">
          <div className="flex flex-wrap items-center justify-end gap-2">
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
            <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-sm">
              <button
                type="button"
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${range === "quarter" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                onClick={() => setRange("quarter")}
              >
                Quarterly
              </button>
              <button
                type="button"
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${range === "week" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                onClick={() => setRange("week")}
              >
                Week
              </button>
              <button
                type="button"
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${range === "month" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                onClick={() => setRange("month")}
              >
                Month
              </button>
              <button
                type="button"
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${range === "year" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                onClick={() => setRange("year")}
              >
                Year
              </button>
            </div>
            {range === "quarter" ? (
              <div className="flex items-center gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Quarter</div>
                <select
                  className="h-8 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-semibold text-neutral-700 shadow-sm outline-none focus:border-neutral-300"
                  value={quarter}
                  onChange={(e) => setQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
                >
                  <option value={1}>Q1</option>
                  <option value={2}>Q2</option>
                  <option value={3}>Q3</option>
                  <option value={4}>Q4</option>
                </select>
              </div>
            ) : null}
          </div>
          {summaryQuery.dataUpdatedAt ? (
            <p className="text-[11px] text-neutral-500">
              Updated{" "}
              <time dateTime={new Date(summaryQuery.dataUpdatedAt).toISOString()}>
                {new Date(summaryQuery.dataUpdatedAt).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </p>
          ) : null}
        </div>
      </header>

      {needsPasswordSetup ? (
        <PageBanner variant="error">
          Your account needs a password set. Go to <Link className="underline" to="/profile">Profile</Link> and click{" "}
          <span className="font-semibold">Reset password</span>.
        </PageBanner>
      ) : null}

      {companiesQuery.isLoading && (
        <Card className="rounded-xl border border-neutral-200 shadow-sm">
          <CardContent className="py-6 text-sm text-neutral-600">Loading companies…</CardContent>
        </Card>
      )}

      {!companiesQuery.isLoading && companiesQuery.isError && (
        <Card className="rounded-xl border border-neutral-200 shadow-sm">
          <CardHeader>
            <CardTitle>Couldn’t load companies</CardTitle>
            <CardDescription>{toApiError(companiesQuery.error).message}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {!companiesQuery.isLoading && companies.length === 0 && (
        <Card className="rounded-xl border border-neutral-200 shadow-sm">
          <CardHeader>
            <CardTitle>No companies yet</CardTitle>
            <CardDescription>Create a company, then add compliance items to generate deadlines.</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            {!isMeLoading && activeCompanyRole === "platform_admin" ? (
              <Button asChild>
                <Link to="/companies">Go to companies</Link>
              </Button>
            ) : (
              <div className="text-sm text-neutral-600">Ask a platform admin to create your company.</div>
            )}
          </CardContent>
        </Card>
      )}

      {resolvedActiveCompanyId && (
        <>
          <DashboardOnboarding
            companyId={resolvedActiveCompanyId}
            showOnboarding={showOnboarding}
            hasTemplate={hasTemplate}
            hasInstances={hasInstances}
            inviteDone={inviteDone}
            canManageInvites={canManageInvites}
            onGenerated={() => {
              void queryClient.invalidateQueries({ queryKey: ["onboarding-templates", resolvedActiveCompanyId] });
            }}
          />

          {summaryQuery.isLoading && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <MetricCard title="Overdue" value="—" tone="danger" hint="Loading…" />
              <MetricCard title="Due today" value="—" tone="warning" hint="Loading…" />
              <MetricCard title="Completed" value="—" tone="muted" hint="Loading…" />
              <MetricCard title="Pending review" value="—" tone="info" hint="Loading…" />
            </div>
          )}

          {summaryQuery.isError && <PageBanner variant="error">{toApiError(summaryQuery.error).message}</PageBanner>}

          {summaryQuery.data && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <MetricCard
                  title="Overdue"
                  value={summaryQuery.data.overdue_count}
                  tone="danger"
                  hint="Open work past due."
                  to={`${instancesBase}&status=overdue`}
                />
                <MetricCard
                  title="Due today"
                  value={summaryQuery.data.due_today_count}
                  tone="warning"
                  hint="Still open with a due date of today."
                  to={`${instancesBase}&due=today`}
                />
                <MetricCard
                  title="Completed"
                  value={verifiedThis}
                  tone="muted"
                  hint={`Verified instances with due dates in this ${range}.`}
                  to={`${instancesBase}&status=verified`}
                  trend={
                    verifiedPrevQuery.isSuccess ? formatTrend(verifiedThis - verifiedPrev, range) : null
                  }
                />
                <MetricCard
                  title="Pending review"
                  value={pendingReview}
                  tone="info"
                  hint="Submitted, awaiting verification."
                  to={`${instancesBase}&status=submitted`}
                  trend={submittedQuery.isSuccess ? formatTrend(pendingThis - pendingPrev, range) : null}
                />
                <MetricCard
                  title="Missing receipt"
                  value={summaryQuery.data.submitted_missing_receipt_count}
                  tone="warning"
                  hint="Submitted filings missing both receipt doc and reference."
                  to={`${instancesBase}&status=submitted`}
                />
              </div>

              <DashboardHealthStrip
                range={range}
                overdueCount={summaryQuery.data.overdue_count}
                verifiedThis={verifiedThis}
                verifiedPrev={verifiedPrev}
              />

              <Card className="rounded-xl border border-neutral-200 shadow-sm">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-base">Compliance workload trend</CardTitle>
                    <CardDescription>Daily due, completed, and overdue volumes (UTC).</CardDescription>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-sm">
                    <button
                      type="button"
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${trendDays === 30 ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                      onClick={() => setTrendDays(30)}
                    >
                      30 days
                    </button>
                    <button
                      type="button"
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${trendDays === 90 ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                      onClick={() => setTrendDays(90)}
                    >
                      90 days
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  {trendsQuery.isLoading ? (
                    <div className="py-10 text-sm text-neutral-600">Loading trend…</div>
                  ) : trendsQuery.isError ? (
                    <div className="py-10 text-sm font-medium text-red-600">{toApiError(trendsQuery.error).message}</div>
                  ) : (
                    <WorkloadTrendChart rows={trendsQuery.data ?? []} />
                  )}
                </CardContent>
              </Card>

              <NeedsAttentionPanel rows={summaryQuery.data.urgent_instances} />

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
                <MyTasksPanel
                  companyId={resolvedActiveCompanyId}
                  userId={me?.id}
                  fallbackRows={summaryQuery.data.recent_instances}
                />
                <CalendarPeek companyId={resolvedActiveCompanyId} />
              </div>

              <RecentActivityTable rows={summaryQuery.data.recent_activity} />
            </>
          )}
        </>
      )}
    </PageShell>
  );
}
