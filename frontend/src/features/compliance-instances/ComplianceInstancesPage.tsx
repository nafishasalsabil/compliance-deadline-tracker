import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import type { Company } from "@/features/companies/types";
import { getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import type { ComplianceInstance, ComplianceStatus } from "./types";
import { InstanceDetailDrawer } from "./components/InstanceDetailDrawer";
import { companiesService } from "@/services/companies";
import { complianceInstancesService } from "@/services/complianceInstances";
import { toApiError } from "@/services/http";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";
import { InstancesFiltersBar } from "./components/InstancesFiltersBar";
import { InstancesTable } from "./components/InstancesTable";

export function ComplianceInstancesPage() {
  const [companyScope, setCompanyScope] = useState<string | "all">(() => getActiveCompanyId() ?? "all");
  const [status, setStatus] = useState<ComplianceStatus | "all">("all");
  const [busyInstanceId, setBusyInstanceId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerInstanceId, setDrawerInstanceId] = useState<string | null>(null);
  const [drawerPreview, setDrawerPreview] = useState<ComplianceInstance | null>(null);

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });
  const companies = companiesQuery.data ?? [];

  useEffect(() => {
    if (!companies.length) return;
    if (companyScope === "all") return;
    if (!companies.some((c) => c.id === companyScope)) {
      setCompanyScope("all");
    }
  }, [companies, companyScope]);

  const listCompanyId = useMemo(() => {
    if (companyScope === "all") return undefined;
    if (companies.some((c) => c.id === companyScope)) return companyScope;
    return undefined;
  }, [companies, companyScope]);

  const instancesQuery = useQuery({
    queryKey: ["instances", listCompanyId ?? "all", status],
    queryFn: () =>
      complianceInstancesService.list({
        company_id: listCompanyId,
        status: status === "all" ? undefined : status,
      }),
    enabled: !companiesQuery.isLoading && companies.length > 0,
  });

  const patchMutation = useMutation({
    mutationFn: async (args: { instanceId: string; status: ComplianceStatus }) =>
      complianceInstancesService.patchStatus(args.instanceId, { status: args.status }),
    onMutate: async () => {
      setActionError(null);
    },
    onError: (e) => {
      setActionError(toApiError(e).message);
    },
    onSettled: async () => {
      setBusyInstanceId(null);
      await instancesQuery.refetch();
    },
  });

  const showInstancesBlock = !companiesQuery.isLoading && companies.length > 0;

  return (
    <PageShell>
      <PageHeader
        title="Compliance instances"
        description="Each row is a dated obligation generated from your templates. Move work forward or open the drawer for documents and context."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/compliance-items">Manage templates</Link>
          </Button>
        }
      />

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
            <CardDescription>Create a company and compliance items to generate instances.</CardDescription>
          </CardHeader>
        </Card>
      )}

      {showInstancesBlock && (
        <InstancesFiltersBar
          companies={companies as Company[]}
          companyScope={companyScope}
          onCompanyScopeChange={(scope) => {
            setCompanyScope(scope);
            if (scope !== "all") setActiveCompanyId(scope);
          }}
          status={status}
          onStatusChange={setStatus}
        />
      )}

      {showInstancesBlock && instancesQuery.isLoading && (
        <Card>
          <CardContent className="py-8 text-sm text-slate-600">Loading instances…</CardContent>
        </Card>
      )}

      {showInstancesBlock && instancesQuery.isError && (
        <Card>
          <CardHeader>
            <CardTitle>Couldn’t load instances</CardTitle>
            <CardDescription>{toApiError(instancesQuery.error).message}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {showInstancesBlock && !instancesQuery.isLoading && !instancesQuery.isError && instancesQuery.data?.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>No instances in view</CardTitle>
            <CardDescription>Try another company or status, or add compliance items to create deadlines.</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button variant="outline" asChild>
              <Link to="/compliance-items">Go to compliance items</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {showInstancesBlock && !instancesQuery.isLoading && !instancesQuery.isError && (instancesQuery.data?.length ?? 0) > 0 && (
        <InstancesTable
          rows={instancesQuery.data!}
          companies={companies as Company[]}
          busyInstanceId={busyInstanceId}
          onPatchStatus={async (instanceId, nextStatus) => {
            setBusyInstanceId(instanceId);
            await patchMutation.mutateAsync({ instanceId, status: nextStatus });
          }}
          onOpenDetails={(row) => {
            setDrawerPreview(row);
            setDrawerInstanceId(row.id);
            setDrawerOpen(true);
          }}
        />
      )}

      <InstanceDetailDrawer
        open={drawerOpen}
        instanceId={drawerInstanceId}
        preview={drawerPreview}
        onClose={() => {
          setDrawerOpen(false);
          setDrawerInstanceId(null);
          setDrawerPreview(null);
        }}
      />
    </PageShell>
  );
}
