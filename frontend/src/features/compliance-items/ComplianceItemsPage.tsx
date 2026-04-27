import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Company } from "@/features/companies/types";
import { useAuth } from "@/features/auth/AuthProvider";
import { getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import type { ComplianceItem } from "./types";
import { companiesService } from "@/services/companies";
import {
  complianceItemsService,
  type CreateComplianceItemInput,
  type UpdateComplianceItemInput,
} from "@/services/complianceItems";
import { toApiError } from "@/services/http";
import { fieldLabel, fieldSelect } from "@/lib/form-classes";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { ComplianceItemFormPanel } from "./components/ComplianceItemFormPanel";
import { ComplianceItemsTable } from "./components/ComplianceItemsTable";

export function ComplianceItemsPage() {
  const queryClient = useQueryClient();
  const { me, isMeLoading } = useAuth();
  const [companyId, setCompanyId] = useState<string | null>(getActiveCompanyId());
  const [activeFilter, setActiveFilter] = useState<"active" | "inactive" | "all">("active");
  const [panelOpen, setPanelOpen] = useState(false);
  const [editing, setEditing] = useState<ComplianceItem | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });

  const companies = companiesQuery.data ?? [];
  const resolvedCompanyId = useMemo(() => {
    if (!companies.length) return null;
    if (companyId && companies.some((c) => c.id === companyId)) return companyId;
    return companies[0].id;
  }, [companies, companyId]);

  const activeCompanyRole = useMemo(() => {
    if (me?.is_platform_admin) return "platform_admin";
    if (!resolvedCompanyId) return null;
    return companies.find((c) => c.id === resolvedCompanyId)?.current_user_role ?? null;
  }, [companies, me?.is_platform_admin, resolvedCompanyId]);

  const inviteHref = useMemo(() => {
    if (isMeLoading) return null;
    if (activeCompanyRole === "platform_admin") return "/companies";
    if (activeCompanyRole === "admin") return "/organization";
    return null;
  }, [activeCompanyRole, isMeLoading]);

  const isActiveParam = activeFilter === "all" ? undefined : activeFilter === "active";

  const itemsQuery = useQuery({
    queryKey: ["compliance-items", resolvedCompanyId, activeFilter],
    queryFn: () => complianceItemsService.list({ company_id: resolvedCompanyId!, is_active: isActiveParam }),
    enabled: !!resolvedCompanyId,
  });

  const createMutation = useMutation({
    mutationFn: async (input: CreateComplianceItemInput) => complianceItemsService.create(input),
    onSuccess: async () => {
      await itemsQuery.refetch();
      if (resolvedCompanyId) {
        void queryClient.invalidateQueries({ queryKey: ["onboarding-templates", resolvedCompanyId] });
      }
      setPanelOpen(false);
      setEditing(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (args: { itemId: string; input: UpdateComplianceItemInput }) =>
      complianceItemsService.update(args.itemId, args.input),
    onSuccess: async () => {
      await itemsQuery.refetch();
      if (resolvedCompanyId) {
        void queryClient.invalidateQueries({ queryKey: ["onboarding-templates", resolvedCompanyId] });
      }
      setPanelOpen(false);
      setEditing(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (itemId: string) => complianceItemsService.delete(itemId),
    onMutate: async (itemId: string) => setBusyItemId(itemId),
    onSettled: async () => {
      setBusyItemId(null);
      await itemsQuery.refetch();
      if (resolvedCompanyId) {
        void queryClient.invalidateQueries({ queryKey: ["onboarding-templates", resolvedCompanyId] });
      }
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
        title="Compliance items"
        description="Define recurring obligations. Each active template generates dated instances for your team to complete."
        actions={
          <Button
            variant={panelOpen ? "outline" : "default"}
            disabled={!resolvedCompanyId}
            onClick={() => {
              setPanelOpen((v) => !v);
              if (editing) setEditing(null);
            }}
          >
            {panelOpen ? "Close form" : "New item"}
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Scope the list to one company and lifecycle state.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pt-0 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className={fieldLabel}>Company</span>
            <select
              className={fieldSelect}
              value={resolvedCompanyId ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                setCompanyId(id);
                setActiveCompanyId(id);
              }}
              disabled={companiesQuery.isLoading || companies.length === 0}
            >
              {companies.map((c: Company) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <span className={fieldLabel}>Template status</span>
            <select
              className={fieldSelect}
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as "active" | "inactive" | "all")}
              disabled={!resolvedCompanyId}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="all">All</option>
            </select>
          </div>
        </CardContent>
      </Card>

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
            <CardDescription>Create a company first, then add compliance items.</CardDescription>
          </CardHeader>
        </Card>
      )}

      {(panelOpen || editing) && resolvedCompanyId && (
        <ComplianceItemFormPanel
          mode={panelMode}
          defaultCompanyId={resolvedCompanyId}
          item={editing}
          busy={panelBusy}
          error={panelError}
          onSubmit={async (input) => {
            if (editing) {
              await updateMutation.mutateAsync({ itemId: editing.id, input });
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

      {resolvedCompanyId && itemsQuery.isLoading && (
        <Card>
          <CardContent className="py-8 text-sm text-slate-600">Loading compliance items…</CardContent>
        </Card>
      )}

      {resolvedCompanyId && itemsQuery.isError && (
        <Card>
          <CardHeader>
            <CardTitle>Couldn’t load compliance items</CardTitle>
            <CardDescription>{toApiError(itemsQuery.error).message}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {resolvedCompanyId && itemsQuery.data && (
        <ComplianceItemsTable
          items={itemsQuery.data}
          busyItemId={busyItemId}
          inviteHref={inviteHref}
          onCreateTemplate={() => {
            setEditing(null);
            setPanelOpen(true);
          }}
          onEdit={(it) => {
            setEditing(it);
            setPanelOpen(true);
          }}
          onDeactivate={async (it) => {
            setBusyItemId(it.id);
            try {
              await updateMutation.mutateAsync({ itemId: it.id, input: { is_active: false } });
            } finally {
              setBusyItemId(null);
            }
          }}
          onDelete={async (it) => {
            const ok = window.confirm(`Delete "${it.title}"? This will also delete its instances.`);
            if (!ok) return;
            await deleteMutation.mutateAsync(it.id);
          }}
        />
      )}
    </PageShell>
  );
}
