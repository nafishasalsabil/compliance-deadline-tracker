import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BadgeCheck, BadgePlus, Search } from "lucide-react";

import { PageShell } from "@/shared/layout/PageShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { PageBanner } from "@/shared/ui/page-banner";
import { cn } from "@/lib/utils";
import { toApiError } from "@/services/http";
import { companiesService } from "@/services/companies";
import {
  applyFirmTemplate,
  createFirmTemplate,
  getFirmPortfolio,
  getFirmStaff,
  getFirmTemplates,
  type FirmPortfolioItem,
  type FirmTemplate,
} from "@/services/firms";

type Category = "all" | "vat" | "income_tax" | "corporate" | "my_templates";

function freqLabel(f: string): string {
  const v = (f || "").toLowerCase();
  if (v === "monthly") return "Monthly";
  if (v === "quarterly") return "Quarterly";
  if (v === "yearly") return "Yearly";
  return f || "—";
}

function categoryOf(t: FirmTemplate): Exclude<Category, "all"> {
  const key = (t.template_key ?? "").toLowerCase();
  if (!t.template_key) return "my_templates";
  const text = `${t.title} ${key}`.toLowerCase();
  if (text.includes("vat") || text.includes("mushak")) return "vat";
  if (text.includes("income") || text.includes("ait") || text.includes("itr") || text.includes("tax")) return "income_tax";
  if (text.includes("rjsc") || text.includes("corporate") || text.includes("company") || text.includes("trade license")) return "corporate";
  return "corporate";
}

function appliedCountFromPortfolio(portfolio: FirmPortfolioItem[], tmpl: FirmTemplate): number {
  // Best-effort: infer by matching template title to instance title (backend doesn't expose template_id on instances).
  // If backend later adds template_key on items/instances, we should switch to that.
  if (!tmpl.title) return 0;
  const companyIds = new Set<string>();
  for (const row of portfolio) {
    if ((row.title || "").trim().toLowerCase() === tmpl.title.trim().toLowerCase()) {
      companyIds.add(row.company_id);
    }
  }
  return companyIds.size;
}

export function TemplateLibraryPage() {
  const { firmId } = useParams();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyTemplate, setApplyTemplate] = useState<FirmTemplate | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [selectedStaffId, setSelectedStaffId] = useState<string | "">("");

  const [createOpen, setCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createFrequency, setCreateFrequency] = useState<"monthly" | "quarterly" | "yearly">("monthly");
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!notice && !errorMsg) return;
    const t = window.setTimeout(() => {
      setNotice(null);
      setErrorMsg(null);
    }, 2500);
    return () => window.clearTimeout(t);
  }, [notice, errorMsg]);

  const templatesQuery = useQuery({
    queryKey: ["firm-templates", firmId],
    queryFn: () => getFirmTemplates(firmId as string),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });

  const portfolioQuery = useQuery({
    queryKey: ["firm-portfolio-for-templates", firmId],
    queryFn: () => getFirmPortfolio(firmId as string, {}),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });

  // Reuse existing companies list: after firm-based access was added, this should include firm clients.
  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });

  const portfolio = portfolioQuery.data ?? [];
  const templates = templatesQuery.data ?? [];

  const firmStaffQuery = useQuery({
    queryKey: ["firm-staff", firmId],
    queryFn: () => getFirmStaff(firmId as string),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });

  const staffOptions = useMemo(() => {
    return (firmStaffQuery.data ?? [])
      .map((s) => ({ id: s.user_id, name: s.full_name ?? s.email }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [firmStaffQuery.data]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return templates.filter((t) => {
      if (cat !== "all") {
        if (cat === "my_templates") {
          if (t.template_key) return false;
        } else if (categoryOf(t) !== cat) {
          return false;
        }
      }
      if (!needle) return true;
      const hay = `${t.title} ${(t.description ?? "")}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [templates, q, cat]);

  const bdStandard = filtered.filter((t) => !!t.template_key);
  const custom = filtered.filter((t) => !t.template_key);

  const applyMutation = useMutation({
    mutationFn: async () => {
      if (!firmId) throw new Error("Missing firmId");
      if (!applyTemplate) throw new Error("No template selected");
      if (!selectedClientId) throw new Error("Select a client");
      if (!selectedStaffId) throw new Error("Select a staff member");
      return applyFirmTemplate(firmId, applyTemplate.id, {
        company_id: selectedClientId,
        assigned_user_id: selectedStaffId,
      });
    },
    onSuccess: () => {
      const clientName = (companiesQuery.data ?? []).find((c) => c.id === selectedClientId)?.name ?? selectedClientId;
      setNotice(`Template applied — instances generated for ${clientName}`);
      setErrorMsg(null);
      setApplyOpen(false);
      setApplyTemplate(null);
      setSelectedClientId("");
      setSelectedStaffId("");
      void portfolioQuery.refetch();
    },
    onError: (e) => {
      setNotice(null);
      setErrorMsg(toApiError(e).message);
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!firmId) throw new Error("Missing firmId");
      const title = createTitle.trim();
      if (!title) throw new Error("Template title is required");
      return createFirmTemplate(firmId, {
        title,
        description: createDescription.trim() ? createDescription.trim() : null,
        frequency: createFrequency,
        template_key: null,
      });
    },
    onSuccess: async () => {
      setNotice("Template created.");
      setErrorMsg(null);
      setCreateOpen(false);
      setCreateTitle("");
      setCreateDescription("");
      setCreateFrequency("monthly");
      setCreateError(null);
      await templatesQuery.refetch();
    },
    onError: (e) => {
      setCreateError(toApiError(e).message);
    },
  });

  function openApply(t: FirmTemplate) {
    setApplyTemplate(t);
    setApplyOpen(true);
    setErrorMsg(null);
    const firstClient = (companiesQuery.data ?? [])[0]?.id ?? "";
    setSelectedClientId(firstClient);
    setSelectedStaffId(staffOptions[0]?.id ?? "");
  }

  return (
    <PageShell density="comfortable" className="mx-auto w-full max-w-6xl min-w-0 space-y-5">
      <header className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Template library</h1>
          <p className="text-sm leading-snug text-neutral-600">Preloaded BD templates + your firm&apos;s custom templates</p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setCreateOpen(true);
            setCreateError(null);
          }}
        >
          + New template
        </Button>
      </header>

      {notice ? <PageBanner variant="success">{notice}</PageBanner> : null}

      {(templatesQuery.isError || portfolioQuery.isError) && (
        <PageBanner variant="error">
          {templatesQuery.isError ? `Templates: ${toApiError(templatesQuery.error).message}` : null}
          {templatesQuery.isError && portfolioQuery.isError ? " · " : null}
          {portfolioQuery.isError ? `Portfolio: ${toApiError(portfolioQuery.error).message}` : null}
        </PageBanner>
      )}

      <Card>
        <CardContent className="grid gap-3 pt-4 md:grid-cols-[1fr_auto] md:items-center">
          <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 shadow-sm">
            <Search className="size-4 text-neutral-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search templates…"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-neutral-400"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-neutral-200 bg-white p-0.5 shadow-sm">
            {(
              [
                ["all", "All"],
                ["vat", "VAT"],
                ["income_tax", "Income tax"],
                ["corporate", "Corporate"],
                ["my_templates", "My templates"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${cat === k ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-50"}`}
                onClick={() => setCat(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">Bangladesh standard templates</h2>
          <div className="text-xs text-neutral-500">{bdStandard.length} templates</div>
        </div>
        {bdStandard.length === 0 ? (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-4 text-sm text-neutral-700">
            No Bangladesh standard templates match your filters.
          </div>
        ) : (
          <Card className="overflow-hidden">
            <CardContent className="divide-y divide-neutral-100 p-0">
              {bdStandard.map((t) => {
                const applied = appliedCountFromPortfolio(portfolio, t);
                return (
                  <div key={t.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex size-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
                          <BadgeCheck className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-neutral-900">{t.title}</div>
                          <div className="mt-0.5 line-clamp-2 text-xs text-neutral-600">{t.description ?? "—"}</div>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
                          BD standard
                        </span>
                        <span className="inline-flex items-center rounded-full border border-neutral-200 bg-white px-2.5 py-1 font-semibold text-neutral-700">
                          {freqLabel(t.frequency)}
                        </span>
                        <span className="text-neutral-500">{applied} client{applied === 1 ? "" : "s"} applied</span>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <Button variant="outline" size="sm" onClick={() => openApply(t)} disabled={!firmId}>
                        Apply to client
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">Your firm&apos;s custom templates</h2>
          <div className="text-xs text-neutral-500">{custom.length} templates</div>
        </div>
        {custom.length === 0 ? (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-4 text-sm text-neutral-700">
            No custom templates match your filters.
          </div>
        ) : (
          <Card className="overflow-hidden">
            <CardContent className="divide-y divide-neutral-100 p-0">
              {custom.map((t) => (
                <div key={t.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex size-9 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700">
                        <BadgePlus className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-neutral-900">{t.title}</div>
                        <div className="mt-0.5 line-clamp-2 text-xs text-neutral-600">{t.description ?? "—"}</div>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                      <span className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-1 font-semibold text-neutral-700">
                        Custom
                      </span>
                      <span className="inline-flex items-center rounded-full border border-neutral-200 bg-white px-2.5 py-1 font-semibold text-neutral-700">
                        {freqLabel(t.frequency)}
                      </span>
                      {(() => {
                        const applied = appliedCountFromPortfolio(portfolio, t);
                        return (
                          <span className="text-neutral-500">
                            {applied} client{applied === 1 ? "" : "s"} applied
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <Button variant="outline" size="sm" onClick={() => openApply(t)} disabled={!firmId}>
                      Apply to client
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </section>

      {applyOpen && applyTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Apply template</div>
                <div className="mt-1 truncate text-base font-semibold text-neutral-900">{applyTemplate.title}</div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setApplyOpen(false)}>
                Cancel
              </Button>
            </div>
            <div className="space-y-4 px-5 py-5">
              {errorMsg ? <PageBanner variant="error">{errorMsg}</PageBanner> : null}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-neutral-700">Select client</div>
                <select
                  className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  disabled={companiesQuery.isLoading || (companiesQuery.data?.length ?? 0) === 0}
                >
                  <option value="" disabled>
                    Select a client
                  </option>
                  {(companiesQuery.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="text-[11px] text-neutral-500">
                  Uses your accessible companies list (includes firm clients).
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-neutral-700">Assign to staff member</div>
                <select
                  className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  disabled={firmStaffQuery.isLoading || staffOptions.length === 0}
                >
                  <option value="" disabled>
                    Select staff member
                  </option>
                  {staffOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name ? `${s.name}` : s.id.slice(0, 8) + "…"}
                    </option>
                  ))}
                </select>
                <div className="text-[11px] text-neutral-500">
                  Select a firm staff member to assign the generated compliance item.
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-neutral-200 pt-4">
                <Button variant="outline" onClick={() => setApplyOpen(false)} disabled={applyMutation.isPending}>
                  Cancel
                </Button>
                <Button
                  onClick={() => applyMutation.mutate()}
                  disabled={
                    applyMutation.isPending ||
                    !firmId ||
                    !selectedClientId ||
                    !selectedStaffId ||
                    companiesQuery.isLoading ||
                    firmStaffQuery.isLoading
                  }
                >
                  {applyMutation.isPending ? "Applying…" : "Apply template"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Create template</div>
                <div className="mt-1 truncate text-base font-semibold text-neutral-900">New custom template</div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)} disabled={createMutation.isPending}>
                Cancel
              </Button>
            </div>
            <div className="space-y-4 px-5 py-5">
              {createError ? <PageBanner variant="error">{createError}</PageBanner> : null}

              <div className="space-y-2">
                <label className="block text-sm font-medium text-neutral-800">Title</label>
                <input
                  className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="e.g. Monthly VAT return — Mushak 9.1 (custom)"
                  autoFocus
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-neutral-800">Description (optional)</label>
                <input
                  className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  placeholder="Short description shown in the library"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-neutral-800">Frequency</label>
                <select
                  className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                  value={createFrequency}
                  onChange={(e) => setCreateFrequency(e.target.value as "monthly" | "quarterly" | "yearly")}
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-neutral-200 pt-4">
                <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createMutation.isPending}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createMutation.mutate()}
                  disabled={createMutation.isPending || !createTitle.trim()}
                >
                  {createMutation.isPending ? "Creating…" : "Create template"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}

