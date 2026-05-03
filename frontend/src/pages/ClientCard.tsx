import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";

import { PageShell } from "@/shared/layout/PageShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { PageBanner } from "@/shared/ui/page-banner";
import { MetricCard } from "@/features/dashboard/components/MetricCard";
import { StatusBadge } from "@/features/compliance-instances/components/StatusBadge";
import { toApiError } from "@/services/http";
import { companiesService } from "@/services/companies";
import { documentsService } from "@/services/documents";
import { instanceChecklistService, type ChecklistRow, type ChecklistStatus } from "@/services/instanceChecklist";
import { complianceInstancesService } from "@/services/complianceInstances";
import { getClientInstances, getFirmStaff, type ClientInstance, type FirmPortfolioStatus, type FirmStaffMember } from "@/services/firms";
import { cn } from "@/lib/utils";
import { setActiveCompanyId } from "@/features/companies/activeCompany";

type FeedStatus = "all" | FirmPortfolioStatus;

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

function initialsFromCompany(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "C";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (a + b).toUpperCase();
}

function urgencyLabel(dueIso: string, status: FirmPortfolioStatus): { label: string; tone: "danger" | "warning" | "muted" } {
  const due = new Date(dueIso);
  const now = new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const days = Math.floor((startOfUtcDay(due).getTime() - startOfUtcDay(now).getTime()) / msPerDay);
  if (status === "overdue") return { label: `${Math.abs(days)}d overdue`, tone: "danger" };
  if (days === 0) return { label: "Due today", tone: "warning" };
  if (days > 0 && days <= 3) return { label: `Due in ${days}d`, tone: "warning" };
  return { label: due.toLocaleDateString(), tone: "muted" };
}

function effectiveStatus(row: ClientInstance): FirmPortfolioStatus {
  const due = new Date(row.due_date);
  const todayStart = startOfUtcDay(new Date());
  if ((row.status === "pending" || row.status === "in_progress") && due.getTime() < todayStart.getTime()) return "overdue";
  return row.status;
}

export function ClientCardPage() {
  const { firmId, companyId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<FeedStatus>("all");
  const [checklistOpenFor, setChecklistOpenFor] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });
  const company = useMemo(() => (companiesQuery.data ?? []).find((c) => c.id === companyId) ?? null, [companiesQuery.data, companyId]);

  const instancesQuery = useQuery({
    queryKey: ["client-instances", companyId, statusFilter],
    queryFn: () =>
      getClientInstances(companyId as string, {
        status: statusFilter === "all" ? undefined : statusFilter,
      }),
    enabled: !!companyId,
    refetchInterval: 60_000,
  });

  const instances = useMemo(() => (instancesQuery.data ?? []).map((r) => ({ ...r, status: effectiveStatus(r) })), [instancesQuery.data]);
  const firmStaffQuery = useQuery({
    queryKey: ["firm-staff", firmId],
    queryFn: () => getFirmStaff(firmId as string),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });
  const staffOptions = useMemo(() => {
    return (firmStaffQuery.data ?? [])
      .map((s: FirmStaffMember) => ({ id: s.user_id, name: s.full_name ?? s.email, email: s.email }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [firmStaffQuery.data]);

  const monthStart = useMemo(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  }, []);
  const monthEnd = useMemo(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  }, []);

  const overdueCount = useMemo(() => instances.filter((r) => r.status === "overdue").length, [instances]);
  const dueThisMonth = useMemo(() => {
    const s = monthStart.getTime();
    const e = monthEnd.getTime();
    return instances.filter((r) => {
      if (r.status === "verified") return false;
      const t = new Date(r.due_date).getTime();
      return t >= s && t <= e;
    }).length;
  }, [instances, monthStart, monthEnd]);
  const submittedCount = useMemo(() => instances.filter((r) => r.status === "submitted").length, [instances]);
  const totalFilings = useMemo(() => {
    const set = new Set(instances.map((r) => r.compliance_item?.title ?? r.compliance_item_id));
    return set.size;
  }, [instances]);

  const healthPct = useMemo(() => {
    const s = monthStart.getTime();
    const e = monthEnd.getTime();
    let total = 0;
    let done = 0;
    for (const r of instances) {
      const t = new Date(r.due_date).getTime();
      if (t < s || t > e) continue;
      total += 1;
      if (r.status === "submitted" || r.status === "verified") done += 1;
    }
    return total > 0 ? Math.round((done / total) * 100) : 0;
  }, [instances, monthStart, monthEnd]);

  const docsQuery = useQuery({
    queryKey: ["client-docs", companyId],
    queryFn: async () => {
      const rows = instancesQuery.data ?? [];
      const docs = await Promise.all(rows.map((r) => documentsService.listByInstance(r.id)));
      return docs.flat().map((d) => ({ ...d, _instance_id: d.compliance_instance_id }));
    },
    enabled: !!companyId && instancesQuery.isFetched,
  });

  const assignMutation = useMutation({
    mutationFn: async (args: { instanceId: string; assigned_user_id: string | null }) => {
      return complianceInstancesService.patchStatus(args.instanceId, { assigned_user_id: args.assigned_user_id });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["client-instances", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["firm-portfolio-for-staff-workload", firmId] });
      await queryClient.invalidateQueries({ queryKey: ["firm-portfolio", firmId], exact: false });
      await queryClient.invalidateQueries({ queryKey: ["firm-portfolio-for-clients", firmId] });
      await queryClient.invalidateQueries({ queryKey: ["firm-portfolio-for-templates", firmId] });
    },
  });

  const instanceTitleById = useMemo(() => {
    const out = new Map<string, string>();
    for (const r of instancesQuery.data ?? []) {
      out.set(r.id, r.compliance_item?.title ?? "—");
    }
    return out;
  }, [instancesQuery.data]);

  return (
    <PageShell density="comfortable" className="mx-auto w-full max-w-6xl min-w-0 space-y-5">
      <header className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <nav className="text-xs text-neutral-500">
            <Link className="hover:underline" to={`/firm/${encodeURIComponent(firmId ?? "")}/dashboard`}>Firm dashboard</Link>
            <span className="px-2">/</span>
            <Link className="hover:underline" to={`/firm/${encodeURIComponent(firmId ?? "")}/clients`}>Clients</Link>
            <span className="px-2">/</span>
            <span className="font-medium text-neutral-700">{company?.name ?? companyId}</span>
          </nav>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">{company?.name ?? "Client"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (!firmId) return;
              navigate(`/firm/${encodeURIComponent(firmId)}/templates`);
            }}
          >
            Apply template
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (!companyId) return;
              setActiveCompanyId(companyId);
              navigate("/compliance-items");
            }}
          >
            + Add filing
          </Button>
        </div>
      </header>

      {instancesQuery.isError ? <PageBanner variant="error">{toApiError(instancesQuery.error).message}</PageBanner> : null}
      {assignMutation.isError ? <PageBanner variant="error">{toApiError(assignMutation.error).message}</PageBanner> : null}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-neutral-900 text-sm font-semibold text-white">
              {initialsFromCompany(company?.name ?? "Client")}
            </div>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold text-neutral-900">{company?.name ?? companyId}</div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-600">
                <span>VAT: Unknown</span>
                <span>BIN: —</span>
                <span>Assigned staff: —</span>
                <span>Date added: {company?.created_at ? new Date(company.created_at).toLocaleDateString() : "—"}</span>
              </div>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            Health {healthPct}%
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard title="Overdue" value={overdueCount} tone="danger" hint="Open work past due." />
        <MetricCard title="Due this month" value={dueThisMonth} tone="warning" hint="Not verified and due in current month." />
        <MetricCard title="Submitted" value={submittedCount} tone="success" hint="Awaiting verification." />
        <MetricCard title="Total filings" value={totalFilings} tone="muted" hint="Unique template titles." />
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">Compliance filings</CardTitle>
            <div className="text-sm text-neutral-600">Deadlines scoped to this client.</div>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-sm">
            {(["all", "overdue", "pending", "in_progress", "submitted"] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${statusFilter === k ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                onClick={() => setStatusFilter(k)}
              >
                {k === "all" ? "All" : k.replaceAll("_", " ")}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {instancesQuery.isLoading ? (
            <div className="py-10 text-sm text-neutral-600">Loading instances…</div>
          ) : instances.length === 0 ? (
            <div className="py-10 text-sm text-neutral-600">No filings found.</div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {instances.map((r) => {
                const urg = urgencyLabel(r.due_date, r.status);
                const border =
                  r.status === "overdue"
                    ? "border-l-red-500"
                    : urg.tone === "warning"
                      ? "border-l-amber-500"
                      : "border-l-transparent";
                return (
                  <div key={r.id} className={cn("flex items-center gap-3 border-l-4 px-3 py-3", border)}>
                    <div className="shrink-0">
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-neutral-900">{r.compliance_item?.title ?? "—"}</div>
                      <div className="mt-1 text-xs text-neutral-600">{urg.label}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setChecklistOpenFor(r.id)}
                        title="View and update evidence checklist"
                      >
                        Checklist
                      </Button>
                      <select
                        className="h-9 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-semibold text-neutral-700 shadow-sm outline-none focus:border-neutral-300"
                        value={r.assigned_user_id ?? "unassigned"}
                        onChange={async (e) => {
                          const next = e.target.value === "unassigned" ? null : e.target.value;
                          await assignMutation.mutateAsync({ instanceId: r.id, assigned_user_id: next });
                        }}
                        disabled={assignMutation.isPending}
                        title="Assign staff"
                      >
                        <option value="unassigned">Unassigned</option>
                        {staffOptions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <div
                        className="flex size-9 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white"
                        title={r.assigned_user_full_name ?? "Unassigned"}
                      >
                        {(r.assigned_user_full_name ?? "U").slice(0, 1).toUpperCase()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {checklistOpenFor ? (
        <ChecklistModal
          instanceId={checklistOpenFor}
          onClose={() => setChecklistOpenFor(null)}
        />
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Evidence documents</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {docsQuery.isLoading ? (
            <div className="py-8 text-sm text-neutral-600">Loading documents…</div>
          ) : docsQuery.isError ? (
            <PageBanner variant="error">{toApiError(docsQuery.error).message}</PageBanner>
          ) : (docsQuery.data?.length ?? 0) === 0 ? (
            <div className="py-8 text-sm text-neutral-600">No documents uploaded for this client yet.</div>
          ) : (
            <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {docsQuery.data!.map((d) => (
                <div key={d.id} className="flex items-start gap-3 px-4 py-3.5">
                  <div className="mt-0.5 flex size-9 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700">
                    <FileText className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-neutral-900">{d.file_name}</div>
                    <div className="mt-0.5 text-xs text-neutral-600">
                      {d.uploaded_by?.full_name ?? d.uploaded_by?.email ?? d.uploaded_by_user_id ?? "Unknown"} ·{" "}
                      {new Date(d.uploaded_at).toLocaleString()}
                      <span className="px-2">·</span>
                      Filing: <span className="font-medium text-neutral-700">{instanceTitleById.get(d.compliance_instance_id) ?? "—"}</span>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => window.open(d.file_url, "_blank", "noopener,noreferrer")}>
                    Open
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}

function ChecklistModal({ instanceId, onClose }: { instanceId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const checklistQuery = useQuery({
    queryKey: ["instance-checklist", instanceId],
    queryFn: () => instanceChecklistService.list(instanceId),
    enabled: !!instanceId,
  });

  const docsQuery = useQuery({
    queryKey: ["instance-docs", instanceId],
    queryFn: () => documentsService.listByInstance(instanceId),
    enabled: !!instanceId,
  });

  const patchMutation = useMutation({
    mutationFn: async (args: { requirementId: string; input: { status?: ChecklistStatus | null; provided_document_id?: string | null; notes?: string | null } }) =>
      instanceChecklistService.patch(instanceId, args.requirementId, args.input),
    onSuccess: async () => {
      await checklistQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ["client-docs"], exact: false });
    },
  });

  const [notesByReq, setNotesByReq] = useState<Record<string, string>>({});
  const [docByReq, setDocByReq] = useState<Record<string, string>>({});
  const [statusByReq, setStatusByReq] = useState<Record<string, ChecklistStatus>>({});

  const rows: ChecklistRow[] = checklistQuery.data ?? [];
  const docs = docsQuery.data ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Evidence checklist</div>
            <div className="mt-1 truncate text-base font-semibold text-neutral-900">Instance {instanceId.slice(0, 8)}…</div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={patchMutation.isPending}>
            Close
          </Button>
        </div>

        <div className="space-y-3 px-5 py-5">
          {checklistQuery.isError ? <PageBanner variant="error">{toApiError(checklistQuery.error).message}</PageBanner> : null}
          {patchMutation.isError ? <PageBanner variant="error">{toApiError(patchMutation.error).message}</PageBanner> : null}

          {checklistQuery.isLoading ? (
            <div className="py-10 text-sm text-neutral-600">Loading checklist…</div>
          ) : rows.length === 0 ? (
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
              No checklist requirements are defined for this filing template yet. Add requirements from the template editor.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {rows.map((row) => {
                const req = row.requirement;
                const status = statusByReq[req.id] ?? row.status;
                const selectedDoc = docByReq[req.id] ?? row.provided_document?.id ?? "";
                const notes = notesByReq[req.id] ?? row.notes ?? "";
                return (
                  <div key={req.id} className="p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="truncate text-sm font-semibold text-neutral-900">{req.name}</div>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              req.is_required ? "border-amber-200 bg-amber-50 text-amber-800" : "border-neutral-200 bg-neutral-50 text-neutral-700"
                            }`}
                          >
                            {req.is_required ? "Required" : "Optional"}
                          </span>
                        </div>
                        {req.description ? <div className="mt-1 text-xs text-neutral-600">{req.description}</div> : null}
                        {row.provided_document ? (
                          <div className="mt-2 text-xs text-neutral-600">
                            Linked: <span className="font-medium text-neutral-800">{row.provided_document.file_name}</span>
                          </div>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <select
                          className="h-9 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-semibold text-neutral-700 shadow-sm outline-none focus:border-neutral-300"
                          value={status}
                          onChange={async (e) => {
                            const next = e.target.value as ChecklistStatus;
                            setStatusByReq((p) => ({ ...p, [req.id]: next }));
                            if (next === "missing") {
                              await patchMutation.mutateAsync({ requirementId: req.id, input: { status: "missing" } });
                              setDocByReq((p) => ({ ...p, [req.id]: "" }));
                              setNotesByReq((p) => ({ ...p, [req.id]: "" }));
                            }
                            if (next === "waived") {
                              setNotesByReq((p) => ({ ...p, [req.id]: notes || "" }));
                            }
                            if (next === "provided") {
                              setDocByReq((p) => ({ ...p, [req.id]: selectedDoc || "" }));
                            }
                          }}
                          disabled={patchMutation.isPending}
                          title="Checklist status"
                        >
                          <option value="missing">Missing</option>
                          <option value="provided">Provided</option>
                          <option value="waived">Waived</option>
                        </select>
                      </div>
                    </div>

                    {status === "provided" ? (
                      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                        <select
                          className="h-9 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-semibold text-neutral-700 shadow-sm outline-none focus:border-neutral-300"
                          value={selectedDoc}
                          onChange={(e) => setDocByReq((p) => ({ ...p, [req.id]: e.target.value }))}
                          disabled={patchMutation.isPending || docsQuery.isLoading}
                          title="Link a document uploaded for this instance"
                        >
                          <option value="">{docs.length ? "Select a document…" : "No documents uploaded yet"}</option>
                          {docs.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.file_name}
                            </option>
                          ))}
                        </select>
                        <Button
                          size="sm"
                          disabled={patchMutation.isPending || !selectedDoc}
                          onClick={async () => {
                            await patchMutation.mutateAsync({
                              requirementId: req.id,
                              input: { status: "provided", provided_document_id: selectedDoc, notes: notes || null },
                            });
                            setStatusByReq((p) => ({ ...p, [req.id]: "provided" }));
                          }}
                        >
                          Save
                        </Button>
                      </div>
                    ) : null}

                    {status === "waived" ? (
                      <div className="mt-3 grid gap-2">
                        <textarea
                          className="min-h-[72px] w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                          value={notes}
                          onChange={(e) => setNotesByReq((p) => ({ ...p, [req.id]: e.target.value }))}
                          placeholder="Why is this waived? (required)"
                          disabled={patchMutation.isPending}
                        />
                        <div className="flex items-center justify-end">
                          <Button
                            size="sm"
                            disabled={patchMutation.isPending || !notes.trim()}
                            onClick={async () => {
                              await patchMutation.mutateAsync({
                                requirementId: req.id,
                                input: { status: "waived", notes: notes.trim(), provided_document_id: null },
                              });
                              setStatusByReq((p) => ({ ...p, [req.id]: "waived" }));
                            }}
                          >
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

