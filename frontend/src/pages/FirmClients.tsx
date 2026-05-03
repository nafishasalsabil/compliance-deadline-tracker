import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import { PageBanner } from "@/shared/ui/page-banner";

import { PageShell } from "@/shared/layout/PageShell";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { apiFetch, toApiError } from "@/services/http";
import { complianceItemsService } from "@/services/complianceItems";
import { companiesService } from "@/services/companies";
import { getFirmPortfolio, type FirmPortfolioItem } from "@/services/firms";

export function FirmClientsPage() {
  const { firmId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });

  const portfolioQuery = useQuery({
    queryKey: ["firm-portfolio-for-clients", firmId],
    queryFn: () => getFirmPortfolio(firmId as string, {}),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });

  const [complianceItemCountByCompanyId, setComplianceItemCountByCompanyId] = useState<Record<string, number>>({});

  function startOfUtcDay(d: Date): number {
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }

  const todayStartMs = startOfUtcDay(new Date());

  const overdueCountByCompanyId = useMemo(() => {
    const out = new Map<string, number>();
    const portfolio = (portfolioQuery.data ?? []) as FirmPortfolioItem[];

    for (const row of portfolio) {
      const dueMs = new Date(row.due_date).getTime();
      const effectiveStatus =
        (row.status === "pending" || row.status === "in_progress") && dueMs < todayStartMs ? "overdue" : row.status;

      if (effectiveStatus === "overdue") {
        out.set(row.company_id, (out.get(row.company_id) ?? 0) + 1);
      }
    }

    return out;
  }, [portfolioQuery.data, todayStartMs]);

  // Compliance item counts per company (best-effort; can be slow on large portfolios).
  useEffect(() => {
    let cancelled = false;
    async function run() {
      const companies = companiesQuery.data ?? [];
      const ids = companies.map((c) => c.id);
      const countsEntries = await Promise.all(
        ids.map(async (companyId) => {
          try {
            const items = await complianceItemsService.list({ company_id: companyId, is_active: true });
            return [companyId, items.length] as const;
          } catch {
            // If a company slips through access control, just treat it as 0 items.
            return [companyId, 0] as const;
          }
        }),
      );
      if (cancelled) return;

      const next: Record<string, number> = {};
      for (const [companyId, count] of countsEntries) next[companyId] = count;
      setComplianceItemCountByCompanyId(next);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [companiesQuery.data]);

  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);
  const addSuccessTimerRef = useRef<number | null>(null);

  const createClientMutation = useMutation({
    mutationFn: async () => {
      const name = addName.trim();
      if (!firmId) throw new Error("Missing firmId");
      if (!name) throw new Error("Company name is required");

      const created = await companiesService.create({ name });

      // Attempt to link it to the firm by writing firm_id. (Backend may ignore if not supported yet.)
      await apiFetch(`/companies/${encodeURIComponent(created.id)}`, {
        method: "PUT",
        body: JSON.stringify({ name: created.name, firm_id: firmId }),
      });

      return created;
    },
    onSuccess: (created) => {
      if (addSuccessTimerRef.current) window.clearTimeout(addSuccessTimerRef.current);
      setAddError(null);
      setAddSuccess("Client created successfully.");
      void queryClient.invalidateQueries({ queryKey: ["companies"] });

      // Give the user a moment to see the success badge before navigation.
      addSuccessTimerRef.current = window.setTimeout(() => {
        setAddOpen(false);
        setAddName("");
        setAddSuccess(null);
        navigate(`/firm/${encodeURIComponent(firmId as string)}/client/${encodeURIComponent(created.id)}`);
      }, 600);
    },
    onError: (e) => {
      setAddSuccess(null);
      setAddError(toApiError(e).message);
    },
  });

  useEffect(() => {
    return () => {
      if (addSuccessTimerRef.current) window.clearTimeout(addSuccessTimerRef.current);
    };
  }, []);

  return (
    <PageShell density="comfortable">
      <header className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Clients</h1>
          <p className="text-sm leading-snug text-neutral-600">Your firm&apos;s client companies.</p>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setAddOpen(true);
            setAddError(null);
          }}
        >
          + Add client
        </Button>
      </header>

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Create client</div>
                <div className="mt-1 truncate text-base font-semibold text-neutral-900">New company</div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setAddOpen(false)} disabled={createClientMutation.isPending}>
                Cancel
              </Button>
            </div>

            <div className="space-y-4 px-5 py-5">
              {addSuccess ? <PageBanner variant="success">{addSuccess}</PageBanner> : null}
              {addError ? <PageBanner variant="error">{addError}</PageBanner> : null}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-neutral-800">Company name</label>
                <input
                  autoFocus
                  className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="e.g. Anna Logistics"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-neutral-200 pt-4">
                <Button variant="outline" onClick={() => setAddOpen(false)} disabled={createClientMutation.isPending}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createClientMutation.mutate()}
                  disabled={createClientMutation.isPending || !addName.trim()}
                >
                  {createClientMutation.isPending ? "Creating…" : "Create"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {(companiesQuery.isError || portfolioQuery.isError) && (
        <PageBanner variant="error">
          {companiesQuery.isError ? `Companies: ${toApiError(companiesQuery.error).message}` : null}
          {companiesQuery.isError && portfolioQuery.isError ? " · " : null}
          {portfolioQuery.isError ? `Portfolio: ${toApiError(portfolioQuery.error).message}` : null}
        </PageBanner>
      )}

      {companiesQuery.isLoading ? (
        <Card>
          <CardContent className="py-8 text-sm text-neutral-600">Loading clients…</CardContent>
        </Card>
      ) : (companiesQuery.data?.length ?? 0) === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-4 text-sm text-neutral-700">
          No clients yet. Add your first client to get started.
        </div>
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="divide-y divide-neutral-100 p-0">
            {(companiesQuery.data ?? []).map((c) => {
              const complianceCount = complianceItemCountByCompanyId[c.id] ?? 0;
              const overdueCount = overdueCountByCompanyId.get(c.id) ?? 0;
              const createdAt = c.created_at ? new Date(c.created_at) : null;

              const initials = (c.name || "")
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((s) => s[0]?.toUpperCase())
                .join("") || "C";

              return (
                <button
                  key={c.id}
                  type="button"
                  className="w-full rounded-none text-left"
                  onClick={() => navigate(`/firm/${encodeURIComponent(firmId as string)}/client/${encodeURIComponent(c.id)}`)}
                >
                  <div className="flex items-center gap-4 px-4 py-4 hover:bg-neutral-50">
                    <div className="flex size-10 items-center justify-center rounded-lg border border-neutral-200 bg-white text-sm font-semibold text-neutral-800">
                      {initials}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-neutral-900">{c.name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
                        <span>{complianceCount} compliance item{complianceCount === 1 ? "" : "s"}</span>
                        <span>{overdueCount} overdue instance{overdueCount === 1 ? "" : "s"}</span>
                        <span>
                          Added{" "}
                          {createdAt ? createdAt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" }) : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs font-semibold text-neutral-400">→</div>
                  </div>
                </button>
              );
            })}
          </CardContent>
        </Card>
      )}
    </PageShell>
  );
}

