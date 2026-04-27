import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { useAuth } from "@/features/auth/AuthProvider";
import { getActiveCompanyId } from "@/features/companies/activeCompany";
import type { Company } from "@/features/companies/types";
import { CompanyFormPanel } from "@/features/companies/components/CompanyFormPanel";
import { CompanyMembersPanel } from "@/features/companies/components/CompanyMembersPanel";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { companiesService } from "@/services/companies";
import { toApiError } from "@/services/http";
import { PageBanner } from "@/shared/ui/page-banner";

export function OrganizationSettingsPage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(getActiveCompanyId());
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

  const resolvedActive = useMemo<Company | null>(() => {
    if (!companies.length) return null;
    if (activeId) {
      const found = companies.find((c) => c.id === activeId);
      if (found) return found;
    }
    return companies[0];
  }, [companies, activeId]);

  const membersQuery = useQuery({
    queryKey: ["company-members", resolvedActive?.id],
    queryFn: () => companiesService.listMembers(resolvedActive!.id),
    enabled: !!resolvedActive?.id,
  });

  const updateMutation = useMutation({
    mutationFn: async (args: { companyId: string; input: { name: string } }) =>
      companiesService.update(args.companyId, args.input),
    onSuccess: async () => {
      await companiesQuery.refetch();
      setActionError(null);
      setNotice("Organization updated.");
    },
    onError: (e) => {
      setNotice(null);
      setActionError(toApiError(e).message);
    },
  });

  const inviteMemberMutation = useMutation({
    mutationFn: async (input: { email: string; role: string; send_invite_email: boolean }) => {
      if (!resolvedActive) return;
      await companiesService.inviteMember(resolvedActive.id, input);
    },
    onSuccess: async (_data, variables) => {
      if (!resolvedActive) return;
      await queryClient.fetchQuery({
        queryKey: ["company-members", resolvedActive.id],
        queryFn: () => companiesService.listMembers(resolvedActive.id),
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
      if (!resolvedActive) return;
      await companiesService.removeMember(resolvedActive.id, memberId);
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

  return (
    <PageShell>
      <PageHeader
        title="Organization settings"
        description="Manage your organization name and members."
        actions={null}
      />

      {me?.is_platform_admin ? (
        <PageBanner variant="neutral">
          You&apos;re a platform admin—manage organizations and invitations from{" "}
          <Button asChild variant="link" className="h-auto p-0 text-neutral-900 underline">
            <Link to="/companies">Companies</Link>
          </Button>
          .
        </PageBanner>
      ) : null}

      {notice && <PageBanner variant="success">{notice}</PageBanner>}
      {actionError && <PageBanner variant="error">{actionError}</PageBanner>}

      {resolvedActive ? (
        <>
          <CompanyFormPanel
            mode="edit"
            company={resolvedActive}
            busy={updateMutation.isPending}
            error={updateMutation.isError ? toApiError(updateMutation.error).message : null}
            onSubmit={async (input) => {
              await updateMutation.mutateAsync({ companyId: resolvedActive.id, input });
            }}
          />

          <CompanyMembersPanel
            canManage={true}
            inviterIsPlatformAdmin={Boolean(me?.is_platform_admin)}
            members={membersQuery.data ?? []}
            busy={
              inviteMemberMutation.isPending ||
              removeMemberMutation.isPending ||
              membersQuery.isFetching
            }
            error={memberError || (membersQuery.isError ? toApiError(membersQuery.error).message : null)}
            onInvite={async (input) => {
              await inviteMemberMutation.mutateAsync(input);
            }}
            onRemove={async (member) => {
              const label =
                member.status === "active" ? member.email : `invitation for ${member.email}`;
              const ok = window.confirm(`Remove ${label}?`);
              if (!ok) return;
              await removeMemberMutation.mutateAsync(member.id);
            }}
          />
        </>
      ) : (
        <PageBanner variant="neutral">
          No organization is assigned to your account yet.
        </PageBanner>
      )}
    </PageShell>
  );
}

