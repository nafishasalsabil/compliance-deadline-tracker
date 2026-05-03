import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { PageBanner } from "@/shared/ui/page-banner";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { toApiError } from "@/services/http";
import { getFirmPortfolio, getFirmStaff, type FirmPortfolioItem, type FirmStaffMember } from "@/services/firms";
import { useFirm } from "@/features/firm/FirmProvider";

function initialsFromNameOrEmail(fullName: string | null, email: string): string {
  const src = (fullName ?? "").trim() || email.trim();
  const parts = src.split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase());
  return letters.join("") || "U";
}

function roleLabel(role: string): string {
  const r = (role || "").toLowerCase();
  if (r === "owner") return "Owner";
  if (r === "manager") return "Manager";
  return "Staff";
}

function roleBadgeClass(role: string): string {
  const r = (role || "").toLowerCase();
  if (r === "owner") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (r === "manager") return "border-indigo-200 bg-indigo-50 text-indigo-800";
  return "border-neutral-200 bg-neutral-100 text-neutral-700";
}

export function FirmStaffPage() {
  const { firmId } = useParams();
  const { role, isPlatformAdmin } = useFirm();

  const canInvite = Boolean(isPlatformAdmin || role === "owner" || role === "manager");
  const canChangeRole = Boolean(isPlatformAdmin || role === "owner");
  const canViewPage = Boolean(isPlatformAdmin || role === "owner" || role === "manager");

  const staffQuery = useQuery({
    queryKey: ["firm-staff", firmId],
    queryFn: () => getFirmStaff(firmId as string),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });

  const portfolioQuery = useQuery({
    queryKey: ["firm-portfolio-for-staff-workload", firmId],
    queryFn: () => getFirmPortfolio(firmId as string, {}),
    enabled: !!firmId,
    refetchInterval: 60_000,
  });

  const workloadByUserId = useMemo(() => {
    const out = new Map<string, number>();
    const rows = (portfolioQuery.data ?? []) as FirmPortfolioItem[];
    for (const r of rows) {
      if (!r.assigned_user_id) continue;
      // "Active filings" = anything not completed.
      if (r.status === "submitted" || r.status === "verified") continue;
      out.set(r.assigned_user_id, (out.get(r.assigned_user_id) ?? 0) + 1);
    }
    return out;
  }, [portfolioQuery.data]);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"manager" | "staff">("staff");
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const inviteTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (inviteTimerRef.current) window.clearTimeout(inviteTimerRef.current);
    };
  }, []);

  function sendInviteStub() {
    const email = inviteEmail.trim();
    if (!email) {
      setInviteError("Email is required");
      return;
    }
    if (!email.includes("@")) {
      setInviteError("Enter a valid email");
      return;
    }
    setInviteError(null);
    setInviteNotice(`Invite sent to ${email}`);
    window.alert(`Invite sent to ${email}`);
    if (inviteTimerRef.current) window.clearTimeout(inviteTimerRef.current);
    inviteTimerRef.current = window.setTimeout(() => {
      setInviteOpen(false);
      setInviteEmail("");
      setInviteRole("staff");
      setInviteNotice(null);
    }, 500);
  }

  return (
    <PageShell density="comfortable">
      {!canViewPage ? (
        <PageBanner variant="error">You don&apos;t have access to this page.</PageBanner>
      ) : null}
      <header className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Staff</h1>
          <p className="text-sm leading-snug text-neutral-600">Team members at your firm.</p>
        </div>
        {canInvite ? (
          <Button
            size="sm"
            onClick={() => {
              setInviteOpen(true);
              setInviteError(null);
              setInviteNotice(null);
            }}
          >
            + Invite staff
          </Button>
        ) : null}
      </header>

      {canViewPage ? (
        <>
          {(staffQuery.isError || portfolioQuery.isError) && (
            <PageBanner variant="error">
              {staffQuery.isError ? `Staff: ${toApiError(staffQuery.error).message}` : null}
              {staffQuery.isError && portfolioQuery.isError ? " · " : null}
              {portfolioQuery.isError ? `Portfolio: ${toApiError(portfolioQuery.error).message}` : null}
            </PageBanner>
          )}

          {staffQuery.isLoading ? (
            <Card>
              <CardContent className="py-8 text-sm text-neutral-600">Loading staff…</CardContent>
            </Card>
          ) : (staffQuery.data?.length ?? 0) === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-4 text-sm text-neutral-700">
              No staff yet. Invite your first team member.
            </div>
          ) : (
            <Card className="overflow-hidden">
              <CardContent className="divide-y divide-neutral-100 p-0">
                {(staffQuery.data ?? []).map((s: FirmStaffMember) => {
                  const initials = initialsFromNameOrEmail(s.full_name, s.email);
                  const activeCount = workloadByUserId.get(s.user_id) ?? 0;
                  return (
                    <div
                      key={s.user_id}
                      className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-sm font-semibold text-neutral-800">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="truncate text-sm font-semibold text-neutral-900">{s.full_name ?? s.email}</div>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${roleBadgeClass(s.role)}`}
                            >
                              {roleLabel(s.role)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-neutral-600">{s.email}</div>
                          <div className="mt-1 text-xs font-medium text-neutral-500">{activeCount} active filings</div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {canChangeRole ? (
                          <select
                            className="h-9 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                            value={s.role}
                            onChange={(e) => {
                              window.alert(`Role change not wired yet. Would set ${s.email} to ${e.target.value}.`);
                            }}
                          >
                            <option value="owner">Owner</option>
                            <option value="manager">Manager</option>
                            <option value="staff">Staff</option>
                          </select>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {inviteOpen ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
              <div className="w-full max-w-lg overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl">
                <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Invite staff</div>
                    <div className="mt-1 truncate text-base font-semibold text-neutral-900">Send an invite</div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setInviteOpen(false)}>
                    Cancel
                  </Button>
                </div>

                <div className="space-y-4 px-5 py-5">
                  {inviteNotice ? <PageBanner variant="success">{inviteNotice}</PageBanner> : null}
                  {inviteError ? <PageBanner variant="error">{inviteError}</PageBanner> : null}

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-neutral-800">Email</label>
                    <input
                      autoFocus
                      className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="name@firm.com"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-neutral-800">Role</label>
                    <select
                      className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm font-medium text-neutral-800 shadow-sm outline-none focus:border-neutral-300"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as "manager" | "staff")}
                    >
                      <option value="manager">Manager</option>
                      <option value="staff">Staff</option>
                    </select>
                    <div className="text-[11px] text-neutral-500">Owner cannot be assigned via invite.</div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-neutral-200 pt-4">
                    <Button variant="outline" onClick={() => setInviteOpen(false)}>
                      Cancel
                    </Button>
                    <Button onClick={() => sendInviteStub()} disabled={!inviteEmail.trim()}>
                      Send invite
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </PageShell>
  );
}

