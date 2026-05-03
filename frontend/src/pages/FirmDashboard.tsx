import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { PageShell } from "@/shared/layout/PageShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";
import { MetricCard } from "@/features/dashboard/components/MetricCard";
import { StatusBadge } from "@/features/compliance-instances/components/StatusBadge";
import { toApiError } from "@/services/http";
import { getFirmPortfolio, type FirmPortfolioItem, type FirmPortfolioStatus } from "@/services/firms";
import { cn } from "@/lib/utils";

type RangeMode = "week" | "month" | "upcoming";
type FeedStatus = "all" | "overdue" | "pending" | "in_progress" | "submitted";

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

function endOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

function yyyyMmDdUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function endOfUtcWeek(now: Date): Date {
  // ISO-ish: treat week as Mon-Sun in UTC.
  const day = now.getUTCDay(); // 0 Sun .. 6 Sat
  const iso = day === 0 ? 7 : day;
  const daysToSun = 7 - iso;
  const end = new Date(now);
  end.setUTCDate(now.getUTCDate() + daysToSun);
  return endOfUtcDay(end);
}

function endOfUtcMonth(now: Date): Date {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  return end;
}

function effectiveStatus(row: FirmPortfolioItem): FirmPortfolioStatus {
  const due = new Date(row.due_date);
  const todayStart = startOfUtcDay(new Date());
  if ((row.status === "pending" || row.status === "in_progress") && due.getTime() < todayStart.getTime()) return "overdue";
  return row.status;
}

function urgencyLabel(dueIso: string, status: FirmPortfolioStatus): { label: string; tone: "danger" | "warning" | "muted" } {
  const due = new Date(dueIso);
  const now = new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const days = Math.floor((startOfUtcDay(due).getTime() - startOfUtcDay(now).getTime()) / msPerDay);
  if (status === "overdue") {
    const overdueDays = Math.abs(days);
    return { label: `${overdueDays}d overdue`, tone: "danger" };
  }
  if (days === 0) return { label: "Due today", tone: "warning" };
  if (days > 0 && days <= 3) return { label: `Due in ${days}d`, tone: "warning" };
  return { label: due.toLocaleDateString(), tone: "muted" };
}

function initials(fullName: string | null, fallback: string): string {
  const name = (fullName ?? "").trim();
  if (!name) return fallback;
  const parts = name.split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  const out = (a + b).toUpperCase();
  return out || fallback;
}

export function FirmDashboardPage() {
  const { firmId } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeMode>("week");
  const [statusFilter, setStatusFilter] = useState<FeedStatus>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string | "all">("all");

  const bounds = useMemo(() => {
    const now = new Date();
    if (range === "week") return { due_after: undefined as string | undefined, due_before: yyyyMmDdUtc(endOfUtcWeek(now)) };
    if (range === "month") return { due_after: undefined as string | undefined, due_before: yyyyMmDdUtc(endOfUtcMonth(now)) };
    const todayStart = startOfUtcDay(now);
    return { due_after: yyyyMmDdUtc(todayStart), due_before: undefined as string | undefined };
  }, [range]);

  const portfolioQuery = useQuery({
    queryKey: ["firm-portfolio", firmId, bounds.due_after, bounds.due_before],
    queryFn: () => getFirmPortfolio(firmId as string, { due_after: bounds.due_after, due_before: bounds.due_before }),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });

  const rowsRaw = portfolioQuery.data ?? [];
  const rows = useMemo(() => rowsRaw.map((r) => ({ ...r, status: effectiveStatus(r) })), [rowsRaw]);

  const clientIds = useMemo(() => new Set(rows.map((r) => r.company_id)), [rows]);
  const clientCount = clientIds.size;

  const staffOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string | null; count: number }>();
    for (const r of rows) {
      const id = r.assigned_user_id ?? "";
      if (!id) continue;
      const prev = map.get(id);
      map.set(id, {
        id,
        name: r.assigned_user_full_name ?? prev?.name ?? null,
        count: (prev?.count ?? 0) + 1,
      });
    }
    return Array.from(map.values()).sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (assigneeFilter !== "all" && (r.assigned_user_id ?? null) !== assigneeFilter) return false;
      if (statusFilter === "all") return true;
      return r.status === statusFilter;
    });
  }, [rows, statusFilter, assigneeFilter]);

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const monthEnd = endOfUtcMonth(now);

  const overdueCount = useMemo(() => rows.filter((r) => r.status === "overdue").length, [rows]);
  const dueThisWeekCount = useMemo(() => {
    const end = endOfUtcWeek(now).getTime();
    const start = startOfUtcDay(now).getTime();
    return rows.filter((r) => {
      if (r.status === "verified") return false;
      const t = new Date(r.due_date).getTime();
      return t >= start && t <= end;
    }).length;
  }, [rows, now]);

  const submittedThisMonthCount = useMemo(() => {
    const s = monthStart.getTime();
    const e = monthEnd.getTime();
    return rows.filter((r) => r.status === "submitted" && new Date(r.due_date).getTime() >= s && new Date(r.due_date).getTime() <= e).length;
  }, [rows, monthStart, monthEnd]);

  const submittedMissingReceiptCount = useMemo(() => {
    return rows.filter((r) => {
      if (r.status !== "submitted") return false;
      const hasReceipt = Boolean(r.receipt_document_id);
      const hasRef = Boolean((r.submission_reference ?? "").trim());
      return !hasReceipt && !hasRef;
    }).length;
  }, [rows]);

  const health = useMemo(() => {
    const s = monthStart.getTime();
    const e = monthEnd.getTime();
    let totalDueThisMonth = 0;
    let completedDueThisMonth = 0;
    for (const r of rows) {
      const t = new Date(r.due_date).getTime();
      if (t < s || t > e) continue;
      totalDueThisMonth += 1;
      if (r.status === "submitted" || r.status === "verified") {
        completedDueThisMonth += 1;
      }
    }
    const pct = totalDueThisMonth > 0 ? Math.round((completedDueThisMonth / totalDueThisMonth) * 100) : 0;
    return { completed: completedDueThisMonth, total: totalDueThisMonth, pct };
  }, [rows, monthStart, monthEnd]);

  return (
    <PageShell density="comfortable" className="mx-auto w-full max-w-6xl min-w-0 space-y-5">
      <header className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Firm portfolio</h1>
          <p className="text-sm leading-snug text-neutral-600">
            {clientCount} client{clientCount === 1 ? "" : "s"} · Cross-client deadline feed
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:items-end">
          <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-sm">
            <button
              type="button"
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${range === "week" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
              onClick={() => setRange("week")}
            >
              This week
            </button>
            <button
              type="button"
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${range === "month" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
              onClick={() => setRange("month")}
            >
              This month
            </button>
            <button
              type="button"
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${range === "upcoming" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
              onClick={() => setRange("upcoming")}
            >
              All upcoming
            </button>
          </div>
          {portfolioQuery.dataUpdatedAt ? (
            <p className="text-[11px] text-neutral-500">
              Updated{" "}
              <time dateTime={new Date(portfolioQuery.dataUpdatedAt).toISOString()}>
                {new Date(portfolioQuery.dataUpdatedAt).toLocaleString(undefined, {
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

      {portfolioQuery.isError ? <PageBanner variant="error">{toApiError(portfolioQuery.error).message}</PageBanner> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard title="Overdue" value={overdueCount} tone="danger" hint="Open work past due." />
        <MetricCard title="Due this week" value={dueThisWeekCount} tone="warning" hint="Not verified and due within 7 days." />
        <MetricCard title="Submitted this month" value={submittedThisMonthCount} tone="success" hint="Awaiting verification." />
        <MetricCard title="Missing receipt" value={submittedMissingReceiptCount} tone="warning" hint="Submitted filings missing both receipt doc and reference." />
        <MetricCard title="Portfolio health" value={`${health.pct}%`} tone="success" hint="Completed filings due this month." />
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Health</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium text-neutral-800">{health.pct}%</div>
            <div className="text-xs text-neutral-600">
              {health.completed} of {health.total} instances due this month submitted or verified
            </div>
          </div>
          <div className="mt-3 h-2 w-full rounded-full bg-neutral-100">
            <div
              className="h-2 rounded-full bg-emerald-600"
              style={{ width: `${Math.max(0, Math.min(100, health.pct))}%` }}
              aria-label="Portfolio health percentage"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">Deadlines</CardTitle>
            <div className="text-sm text-neutral-600">Filter across clients and staff.</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-sm">
              {(
                [
                  ["all", "All"],
                  ["overdue", "Overdue"],
                  ["pending", "Pending"],
                  ["in_progress", "In progress"],
                  ["submitted", "Submitted"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${statusFilter === k ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                  onClick={() => setStatusFilter(k)}
                >
                  {label}
                </button>
              ))}
            </div>
            {staffOptions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-sm">
                <button
                  type="button"
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${assigneeFilter === "all" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                  onClick={() => setAssigneeFilter("all")}
                >
                  All staff
                </button>
                {staffOptions.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${assigneeFilter === s.id ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                    onClick={() => setAssigneeFilter(s.id)}
                    title={s.name ?? s.id}
                  >
                    {s.name?.split(" ")[0] ?? s.id.slice(0, 8)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {portfolioQuery.isLoading ? (
            <div className="py-10 text-sm text-neutral-600">Loading portfolio…</div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-sm text-neutral-600">No deadlines match these filters.</div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {filtered.map((r) => {
                const urg = urgencyLabel(r.due_date, r.status);
                const border =
                  r.status === "overdue"
                    ? "border-l-red-500"
                    : urg.tone === "warning"
                      ? "border-l-amber-500"
                      : "border-l-transparent";
                const staffInitials = initials(r.assigned_user_full_name, (r.assigned_user_id ?? "U").slice(0, 1).toUpperCase());
                return (
                  <button
                    key={r.instance_id}
                    type="button"
                    className={cn(
                      "flex w-full items-center gap-3 border-l-4 px-3 py-3 text-left outline-none transition-colors hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-neutral-900/10",
                      border,
                    )}
                    onClick={() => {
                      if (!firmId) return;
                      navigate(`/firm/${encodeURIComponent(firmId)}/client/${encodeURIComponent(r.company_id)}`);
                    }}
                  >
                    <div className="shrink-0">
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <div className="truncate text-sm font-semibold text-neutral-900">{r.company_name}</div>
                        <div className="text-xs text-neutral-400">•</div>
                        <div className="truncate text-sm text-neutral-700">{r.title}</div>
                      </div>
                      <div className="mt-1 text-xs text-neutral-600">{urg.label}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <div className="text-xs font-medium text-neutral-700">
                          {new Date(r.due_date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {r.assigned_user_full_name ? r.assigned_user_full_name : "Unassigned"}
                        </div>
                      </div>
                      <div
                        className="flex size-9 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white"
                        title={r.assigned_user_full_name ?? "Unassigned"}
                      >
                        {staffInitials}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}

