import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { CompanySwitcher } from "@/features/companies/CompanySwitcher";
import { clearActiveCompanyId, getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import type { Company } from "@/features/companies/types";
import { CompanyFormPanel } from "@/features/companies/components/CompanyFormPanel";
import { CompanyMembersPanel } from "@/features/companies/components/CompanyMembersPanel";
import { CompaniesTable } from "@/features/companies/components/CompaniesTable";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { companiesService } from "@/services/companies";
import { toApiError } from "@/services/http";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";

export function CompaniesPage() {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(getActiveCompanyId());
  const [panelOpen, setPanelOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [busyCompanyId, setBusyCompanyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);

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

  const activeCompanyRole = useMemo(() => {
    if (!resolvedActiveId) return null;
    const c = companies.find((x) => x.id === resolvedActiveId);
    return c?.current_user_role ?? null;
  }, [companies, resolvedActiveId]);

  const canManageCompany = activeCompanyRole === "admin" || activeCompanyRole === "platform_admin";
  const canCreateCompany = activeCompanyRole === "platform_admin";

  const membersQuery = useQuery({
    queryKey: ["company-members", resolvedActiveId],
    queryFn: () => companiesService.listMembers(resolvedActiveId as string),
    enabled: !!resolvedActiveId && canManageCompany,
  });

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

  const inviteMemberMutation = useMutation({
    mutationFn: async (input: { email: string; role: string; send_invite_email: boolean }) => {
      if (!resolvedActiveId) return;
      await companiesService.inviteMember(resolvedActiveId, input);
    },
    onSuccess: async (_data, variables) => {
      if (!resolvedActiveId) return;
      await queryClient.fetchQuery({
        queryKey: ["company-members", resolvedActiveId],
        queryFn: () => companiesService.listMembers(resolvedActiveId),
      });
      setMemberError(null);
      let msg = "Member added to this organization.";
      if (variables.send_invite_email) {
        msg += " If Supabase Auth mailer is enabled, they may receive an invite email.";
      }
      setNotice(msg);
    },
    onError: (e) => {
      setNotice(null);
      setMemberError(toApiError(e).message);
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      if (!resolvedActiveId) return;
      await companiesService.removeMember(resolvedActiveId, memberId);
    },
    onSuccess: async () => {
      await membersQuery.refetch();
      setMemberError(null);
      setNotice("Member removed.");
    },
    onError: (e) => {
      setNotice(null);
      setMemberError(toApiError(e).message);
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
          canCreateCompany ? (
            <Button
              variant={panelOpen ? "outline" : "default"}
              onClick={() => {
                setPanelOpen((v) => !v);
                if (editing) setEditing(null);
              }}
            >
              {panelOpen ? "Close form" : "New company"}
            </Button>
          ) : null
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
            {canManageCompany ? (
              <CompanySwitcher
                companies={companies}
                activeCompanyId={resolvedActiveId}
                onChange={(id) => {
                  setActiveId(id);
                  setActiveCompanyId(id);
                  setMemberError(null);
                }}
              />
            ) : (
              <div className="text-sm font-medium text-neutral-900">
                {companies.find((c) => c.id === resolvedActiveId)?.name}
                <div className="mt-1 text-xs font-normal text-neutral-600">You have member access.</div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!companiesQuery.isLoading && resolvedActiveId && (
        <CompanyMembersPanel
          members={membersQuery.data ?? []}
          canManage={canManageCompany}
          busy={inviteMemberMutation.isPending || removeMemberMutation.isPending || membersQuery.isFetching}
          error={
            canManageCompany
              ? memberError || (membersQuery.isError ? toApiError(membersQuery.error).message : null)
              : null
          }
          onInvite={async (input) => {
            await inviteMemberMutation.mutateAsync(input);
          }}
          onRemove={async (member) => {
            const label = member.status === "active" ? member.email : `invitation for ${member.email}`;
            const ok = window.confirm(`Remove ${label}?`);
            if (!ok) return;
            await removeMemberMutation.mutateAsync(member.id);
          }}
        />
      )}

      {(panelOpen || editing) && (
        <CompanyFormPanel
          mode={panelMode}
          company={editing}
          busy={panelBusy}
          error={panelError}
          showAdminEmail={activeCompanyRole === "platform_admin"}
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
          canManageCompanies={canManageCompany}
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
