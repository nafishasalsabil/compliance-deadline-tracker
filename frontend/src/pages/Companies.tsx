import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { CompanySwitcher } from "@/features/companies/CompanySwitcher";
import { clearActiveCompanyId, getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import type { Company } from "@/features/companies/types";
import { CompanyFormPanel } from "@/features/companies/components/CompanyFormPanel";
import { CompaniesTable } from "@/features/companies/components/CompaniesTable";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { companiesService } from "@/services/companies";
import { toApiError } from "@/services/http";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";

export function CompaniesPage() {
  const [activeId, setActiveId] = useState<string | null>(getActiveCompanyId());
  const [panelOpen, setPanelOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [busyCompanyId, setBusyCompanyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });

  const companies = companiesQuery.data ?? [];
  const resolvedActiveId = useMemo(() => {
    if (!companies.length) return null;
    if (activeId && companies.some((c) => c.id === activeId)) return activeId;
    return companies[0].id;
  }, [companies, activeId]);

  const createMutation = useMutation({
    mutationFn: async (input: { name: string }) => companiesService.create(input),
    onSuccess: async (created) => {
      await companiesQuery.refetch();
      setPanelOpen(false);
      setEditing(null);
      setActiveId(created.id);
      setActiveCompanyId(created.id);
      setActionError(null);
      setNotice("Company created.");
    },
    onError: (e) => {
      setNotice(null);
      setActionError(toApiError(e).message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (args: { companyId: string; input: { name: string } }) =>
      companiesService.update(args.companyId, args.input),
    onSuccess: async () => {
      await companiesQuery.refetch();
      setEditing(null);
      setPanelOpen(false);
      setActionError(null);
      setNotice("Company updated.");
    },
    onError: (e) => {
      setNotice(null);
      setActionError(toApiError(e).message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (companyId: string) => companiesService.delete(companyId),
    onMutate: async (companyId: string) => {
      setBusyCompanyId(companyId);
      setActionError(null);
    },
    onSettled: async () => {
      setBusyCompanyId(null);
      await companiesQuery.refetch();
    },
    onSuccess: async (_, companyId) => {
      if (companyId === resolvedActiveId) {
        clearActiveCompanyId();
        setActiveId(null);
      }
      setNotice("Company deleted.");
    },
    onError: (e) => {
      setNotice(null);
      setActionError(toApiError(e).message);
    },
  });

  const panelMode: "create" | "edit" = editing ? "edit" : "create";
  const panelBusy = createMutation.isPending || updateMutation.isPending;
  const panelError =
    (createMutation.isError && toApiError(createMutation.error).message) ||
    (updateMutation.isError && toApiError(updateMutation.error).message) ||
    null;

  return (
    <PageShell>
      <PageHeader
        title="Companies"
        description="Create and manage organizations. The active company drives filters on the dashboard, compliance items, and instances."
        actions={
          <Button
            variant={panelOpen ? "outline" : "default"}
            onClick={() => {
              setPanelOpen((v) => !v);
              if (editing) setEditing(null);
            }}
          >
            {panelOpen ? "Close form" : "New company"}
          </Button>
        }
      />

      {notice && <PageBanner variant="success">{notice}</PageBanner>}
      {actionError && <PageBanner variant="error">{actionError}</PageBanner>}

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
            <CardDescription>Add your first company to unlock the rest of the workspace.</CardDescription>
          </CardHeader>
        </Card>
      )}

      {!companiesQuery.isLoading && companies.length > 0 && resolvedActiveId && (
        <Card>
          <CardHeader>
            <CardTitle>Active company</CardTitle>
            <CardDescription>Used as the default scope across the app.</CardDescription>
          </CardHeader>
          <CardContent>
            <CompanySwitcher
              companies={companies}
              activeCompanyId={resolvedActiveId}
              onChange={(id) => {
                setActiveId(id);
                setActiveCompanyId(id);
              }}
            />
          </CardContent>
        </Card>
      )}

      {(panelOpen || editing) && (
        <CompanyFormPanel
          mode={panelMode}
          company={editing}
          busy={panelBusy}
          error={panelError}
          onSubmit={async (input) => {
            if (editing) {
              await updateMutation.mutateAsync({ companyId: editing.id, input });
            } else {
              await createMutation.mutateAsync(input);
            }
          }}
          onCancel={
            editing
              ? () => {
                  setEditing(null);
                  setPanelOpen(false);
                }
              : () => setPanelOpen(false)
          }
        />
      )}

      {!companiesQuery.isLoading && !companiesQuery.isError && (
        <CompaniesTable
          companies={companies}
          activeCompanyId={resolvedActiveId}
          busyCompanyId={busyCompanyId}
          onSetActive={(id) => {
            setActiveId(id);
            setActiveCompanyId(id);
          }}
          onEdit={(company) => {
            setEditing(company);
            setPanelOpen(true);
          }}
          onDelete={async (company) => {
            const ok = window.confirm(`Delete "${company.name}"? This cannot be undone.`);
            if (!ok) return;
            await deleteMutation.mutateAsync(company.id);
          }}
        />
      )}
    </PageShell>
  );
}
