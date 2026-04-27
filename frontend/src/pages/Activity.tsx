import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { useAuth } from "@/features/auth/AuthProvider";
import { getActiveCompanyId } from "@/features/companies/activeCompany";
import { companiesService } from "@/services/companies";
import { activityLogsService } from "@/services/activityLogs";
import { toApiError } from "@/services/http";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageBanner } from "@/shared/ui/page-banner";
import { cn } from "@/lib/utils";
import { CheckCircle2, FileUp, Plus, RefreshCcw, Trash2, UserPlus } from "lucide-react";

type ActivityRow = {
  id: string;
  action: string;
  metadata_json: Record<string, unknown> | null;
  created_at: string;
  user_id: string | null;
  company?: { id: string; name: string } | null;
  company_id?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  compliance_instance_id?: string | null;
  compliance_item_id?: string | null;
  user?: { id: string; email: string; full_name?: string | null } | null;
};

function relTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return iso;
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function dayKeyLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return iso.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function dayHeaderLabel(day: string): string {
  const today = dayKeyLocal(new Date().toISOString());
  const yesterday = dayKeyLocal(new Date(Date.now() - 86400000).toISOString());
  if (day === today) return "Today";
  if (day === yesterday) return "Yesterday";
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.valueOf())) return day;
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function iconForAction(action: string) {
  if (action.startsWith("member.")) return UserPlus;
  if (action.startsWith("document.")) return FileUp;
  if (action.includes("deleted")) return Trash2;
  if (action.includes("updated")) return RefreshCcw;
  if (action.includes("created")) return Plus;
  if (action.includes("status")) return RefreshCcw;
  return CheckCircle2;
}

function actionLabel(action: string): string {
  switch (action) {
    case "member.added":
      return "Member invited";
    case "member.removed":
      return "Member removed";
    case "compliance_item.created":
      return "Template created";
    case "compliance_item.updated":
      return "Template updated";
    case "compliance_item.deleted":
      return "Template deleted";
    case "compliance_instance.status_changed":
      return "Instance status changed";
    case "document.created":
      return "Document uploaded";
    case "document.deleted":
      return "Document deleted";
    default:
      return action.replace(/\./g, " ");
  }
}

function sentence(row: ActivityRow): string {
  const actor = row.user?.full_name?.trim() || row.user?.email || (row.user_id ? `User ${row.user_id.slice(0, 8)}…` : "Someone");
  const md = (row.metadata_json ?? {}) as Record<string, any>;
  if (row.action === "member.added") {
    const email = md.email || "a user";
    const role = md.role ? String(md.role) : null;
    return role ? `${actor} invited ${email} as ${role}` : `${actor} invited ${email}`;
  }
  if (row.action === "member.removed") {
    return `${actor} removed a member`;
  }
  if (row.action === "compliance_item.created") {
    return `${actor} created a template`;
  }
  if (row.action === "compliance_item.updated") {
    return `${actor} updated a template`;
  }
  if (row.action === "compliance_item.deleted") {
    return `${actor} deleted a template`;
  }
  if (row.action === "compliance_instance.status_changed") {
    const from = md.from ? String(md.from).replace(/_/g, " ") : null;
    const to = md.to ? String(md.to).replace(/_/g, " ") : null;
    return from && to ? `${actor} changed an instance from ${from} to ${to}` : `${actor} updated an instance`;
  }
  if (row.action === "document.created") {
    const name = md.file_name ? String(md.file_name) : "a document";
    return `${actor} uploaded ${name}`;
  }
  if (row.action === "document.deleted") {
    const name = md.file_name ? String(md.file_name) : "a document";
    return `${actor} deleted ${name}`;
  }
  return `${actor} performed ${row.action.replace(/\./g, " ")}`;
}

function matches(row: ActivityRow, needle: string): boolean {
  const s = needle.trim().toLowerCase();
  if (!s) return true;
  const parts = [
    row.action,
    row.user?.email,
    row.user?.full_name,
    JSON.stringify(row.metadata_json ?? {}),
    row.entity_type,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return parts.includes(s);
}

function Drawer({
  open,
  row,
  onClose,
}: {
  open: boolean;
  row: ActivityRow | null;
  onClose: () => void;
}) {
  if (!open || !row) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-neutral-950/40">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="relative h-full w-full max-w-md border-l border-neutral-200 bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-neutral-900">Activity detail</div>
            <div className="mt-1 text-xs text-neutral-500">{new Date(row.created_at).toLocaleString()}</div>
          </div>
          <Button size="sm" variant="outline" className="border-neutral-200" onClick={onClose}>
            Close
          </Button>
        </div>
        <div className="mt-4 space-y-3 text-sm">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Summary</div>
            <div className="mt-1 text-neutral-900">{sentence(row)}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
              <div className="text-[11px] font-semibold text-neutral-500">Action</div>
              <div className="mt-0.5 font-mono text-neutral-900">{row.action}</div>
            </div>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
              <div className="text-[11px] font-semibold text-neutral-500">Entity</div>
              <div className="mt-0.5 font-mono text-neutral-900">{row.entity_type ?? "—"}</div>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Metadata</div>
            <pre className="mt-1 max-h-[55vh] overflow-auto rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-[12px] leading-relaxed text-neutral-900">
              {JSON.stringify(row.metadata_json ?? {}, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ActivityPage() {
  const { me, isMeLoading } = useAuth();

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
    enabled: !isMeLoading && !!me,
  });
  const companies = companiesQuery.data ?? [];
  const companyNameById = useMemo(() => new Map(companies.map((c) => [c.id, c.name] as const)), [companies]);

  const defaultCompanyId = useMemo(() => {
    const id = getActiveCompanyId();
    if (id && companies.some((c) => c.id === id)) return id;
    return companies[0]?.id ?? null;
  }, [companies]);

  const [companyId, setCompanyId] = useState<string | null>(null);
  useEffect(() => {
    // Platform admins default to global scope (no company_id).
    // Company admins default to the active company for scoped logs.
    if (companyId !== null) return;
    if (me?.is_platform_admin) return;
    setCompanyId(defaultCompanyId);
  }, [companyId, defaultCompanyId, me?.is_platform_admin]);

  const [userId, setUserId] = useState<string>("");
  const [action, setAction] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [searchText, setSearchText] = useState<string>("");

  const canPickCompany = Boolean(me?.is_platform_admin);
  const controlClass =
    "mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm shadow-none outline-none focus:border-neutral-300 focus:outline-none focus:ring-0 focus:shadow-none focus-visible:ring-0 focus-visible:shadow-none";

  const membersQuery = useQuery({
    queryKey: ["company-members", companyId],
    queryFn: () => companiesService.listMembers(companyId!),
    enabled: !!companyId,
  });

  const userOptions = useMemo(() => {
    const rows = membersQuery.data ?? [];
    return rows
      .filter((r) => r.status === "active")
      .map((r) => ({ id: r.id, label: r.email }));
  }, [membersQuery.data]);

  const actionOptions = useMemo(() => {
    const base = [
      "member.added",
      "member.removed",
      "compliance_item.created",
      "compliance_item.updated",
      "compliance_item.deleted",
      "compliance_instance.status_changed",
      "document.created",
      "document.deleted",
    ];
    return base.map((value) => ({ value, label: actionLabel(value) }));
  }, []);

  const queryKey = useMemo(
    () => ["activity-logs", companyId, userId, action, dateFrom, dateTo, searchText],
    [companyId, userId, action, dateFrom, dateTo, searchText],
  );

  const logsQuery = useInfiniteQuery({
    queryKey,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const rows = (await activityLogsService.list({
        company_id: companyId ?? undefined,
        limit: 50,
        cursor_before: pageParam ?? undefined,
        user_id: userId || undefined,
        action: action || undefined,
        date_from: dateFrom ? new Date(`${dateFrom}T00:00:00Z`).toISOString() : undefined,
        date_to: dateTo ? new Date(`${dateTo}T23:59:59Z`).toISOString() : undefined,
        q: searchText || undefined,
      })) as ActivityRow[];
      return rows;
    },
    enabled: canPickCompany ? !!me : !!companyId,
    getNextPageParam: (lastPage) => {
      if (!lastPage || lastPage.length < 50) return undefined;
      const last = lastPage[lastPage.length - 1];
      return last?.created_at ?? undefined;
    },
  });

  const allRows = useMemo(() => (logsQuery.data?.pages ?? []).flat(), [logsQuery.data]);

  const grouped = useMemo(() => {
    const rows = allRows.filter((r) => matches(r, searchText));
    const map = new Map<string, ActivityRow[]>();
    for (const r of rows) {
      const k = dayKeyLocal(r.created_at);
      const arr = map.get(k) ?? [];
      arr.push(r);
      map.set(k, arr);
    }
    const keys = Array.from(map.keys()).sort((a, b) => (a < b ? 1 : -1));
    return keys.map((k) => ({ day: k, rows: map.get(k) ?? [] }));
  }, [allRows, searchText]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (!e?.isIntersecting) return;
        if (logsQuery.hasNextPage && !logsQuery.isFetchingNextPage) {
          void logsQuery.fetchNextPage();
        }
      },
      { rootMargin: "700px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [logsQuery.hasNextPage, logsQuery.isFetchingNextPage, logsQuery.fetchNextPage]);

  const [drawerRow, setDrawerRow] = useState<ActivityRow | null>(null);

  return (
    <PageShell>
      <PageHeader title="Activity" description="A running audit trail of changes in your organization." actions={null} />

      {logsQuery.isError ? <PageBanner variant="error">{toApiError(logsQuery.error).message}</PageBanner> : null}

      <Card className="rounded-xl border border-neutral-200 shadow-sm">
        <CardHeader>
          <CardTitle>Audit timeline</CardTitle>
          <CardDescription>Filter, search, and open an event to view full metadata.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {canPickCompany ? (
              <div className="lg:col-span-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Company</div>
                <select
                  className={controlClass}
                  value={companyId ?? ""}
                  onChange={(e) => setCompanyId(e.target.value || null)}
                >
                  <option value="">All companies</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className={cn(canPickCompany ? "lg:col-span-2" : "lg:col-span-2")}>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">User</div>
              <select
                className={controlClass}
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={membersQuery.isLoading || (canPickCompany && !companyId)}
              >
                <option value="">All</option>
                {userOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Action</div>
              <select
                className={controlClass}
                value={action}
                onChange={(e) => setAction(e.target.value)}
              >
                <option value="">All</option>
                {actionOptions.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">From</div>
              <input
                type="date"
                className={controlClass}
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>
            <div className="lg:col-span-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">To</div>
              <input
                type="date"
                className={controlClass}
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-6">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Search</div>
              <input
                className={controlClass}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search by email, action, template title, file name…"
              />
            </div>
          </div>

          {logsQuery.isLoading ? (
            <div className="py-8 text-sm text-neutral-600">Loading activity…</div>
          ) : allRows.length === 0 ? (
            <EmptyState title="No activity yet" description="Events will show here as your team works." />
          ) : (
            <div className="space-y-6">
              {grouped.map((g) => (
                <div key={g.day}>
                  <div className="mb-2 flex items-center gap-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{dayHeaderLabel(g.day)}</div>
                    <div className="h-px flex-1 bg-neutral-200" aria-hidden />
                  </div>
                  <ul className="space-y-2">
                    {g.rows.map((row) => {
                      const Icon = iconForAction(row.action);
                      return (
                        <li key={row.id}>
                          <button
                            type="button"
                            onClick={() => setDrawerRow(row)}
                            className="w-full rounded-xl bg-white px-3 py-2.5 text-left transition-colors hover:bg-neutral-50"
                          >
                            <div className="flex items-start gap-3">
                              <span
                                className={cn(
                                  "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border shadow-sm ring-1 ring-black/[0.03]",
                                  row.action.includes("deleted")
                                    ? "border-rose-100 bg-rose-50 text-rose-700"
                                    : row.action.startsWith("member.")
                                      ? "border-sky-100 bg-sky-50 text-sky-700"
                                      : row.action.includes("status")
                                        ? "border-emerald-100 bg-emerald-50 text-emerald-700"
                                        : "border-neutral-200 bg-neutral-50 text-neutral-700",
                                )}
                                aria-hidden
                              >
                                <Icon className="size-4" strokeWidth={1.75} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <p className="text-sm font-semibold leading-snug text-neutral-900">{sentence(row)}</p>
                                  <time className="shrink-0 text-xs tabular-nums text-neutral-500" dateTime={row.created_at}>
                                    {relTime(row.created_at)}
                                  </time>
                                </div>
                                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-500">
                                  {canPickCompany ? (
                                    <span>
                                      •{" "}
                                      {row.company?.name ||
                                        (row.company_id ? companyNameById.get(row.company_id) : null) ||
                                        "Unknown company"}
                                    </span>
                                  ) : null}
                                  <span className="font-mono">{row.action}</span>
                                  {row.entity_type ? <span>• {row.entity_type}</span> : null}
                                  {row.compliance_item_id ? (
                                    <span>
                                      • Template{" "}
                                      <span className="font-mono">{row.compliance_item_id.slice(0, 8)}…</span>
                                    </span>
                                  ) : null}
                                  {row.compliance_instance_id ? (
                                    <span>
                                      • Instance{" "}
                                      <span className="font-mono">{row.compliance_instance_id.slice(0, 8)}…</span>
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              <div ref={sentinelRef} />
              {logsQuery.isFetchingNextPage ? (
                <div className="py-6 text-center text-sm text-neutral-600">Loading more…</div>
              ) : logsQuery.hasNextPage ? (
                <div className="py-6 text-center text-xs text-neutral-500">Scroll to load more</div>
              ) : (
                <div className="py-6 text-center text-xs text-neutral-500">End of results</div>
              )}
              {!canPickCompany ? (
                <div className="pt-2 text-xs text-neutral-500">
                  Need to switch organization? Use <Link className="underline" to="/organization">Organization settings</Link>.
                </div>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      <Drawer open={!!drawerRow} row={drawerRow} onClose={() => setDrawerRow(null)} />
    </PageShell>
  );
}

