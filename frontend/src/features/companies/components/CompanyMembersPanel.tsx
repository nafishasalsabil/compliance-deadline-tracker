import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import type { CompanyMember } from "../types";
import { fieldInput, fieldLabel, fieldSelect } from "@/lib/form-classes";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { TableWrap, TBody, TD, TH, THead, TR } from "@/shared/ui/table";
import { cn } from "@/lib/utils";
import { useAuth } from "@/features/auth/AuthProvider";

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return iso;
  return d.toLocaleString();
}

function statusTone(status: CompanyMember["status"]): string {
  return status === "active"
    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
    : "border-sky-200 bg-sky-50 text-sky-800";
}

function MemberTable({
  rows,
  busy,
  onRemove,
}: {
  rows: CompanyMember[];
  busy: boolean;
  onRemove: (member: CompanyMember) => void | Promise<void>;
}) {
  const { me } = useAuth();
  const myEmail = me?.email?.trim().toLowerCase() ?? "";

  return (
    <TableWrap>
      <THead>
        <tr>
          <TH>Email</TH>
          <TH>Role</TH>
          <TH>Status</TH>
          <TH>Added</TH>
          <TH align="right">Action</TH>
        </tr>
      </THead>
      <TBody>
        {rows.map((m) => {
          const isYou =
            (me?.id && m.status === "active" && m.id === me.id) ||
            (myEmail && m.email.toLowerCase() === myEmail);
          return (
            <TR key={m.id} className={cn(isYou && "bg-sky-50/40")}>
              <TD className="font-medium text-neutral-900">
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span>{m.email}</span>
                  {isYou ? (
                    <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                      You
                    </span>
                  ) : null}
                </span>
              </TD>
              <TD className="capitalize text-neutral-700">{m.role.replace(/_/g, " ")}</TD>
              <TD>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold leading-none",
                    statusTone(m.status),
                  )}
                >
                  {m.status === "active" ? "Active" : "Invited"}
                </span>
              </TD>
              <TD className="whitespace-nowrap text-neutral-600 tabular-nums">{formatWhen(m.created_at)}</TD>
              <TD align="right">
                {m.can_remove ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-neutral-200 text-neutral-800"
                    disabled={busy}
                    onClick={() => onRemove(m)}
                  >
                    Remove
                  </Button>
                ) : null}
              </TD>
            </TR>
          );
        })}
      </TBody>
    </TableWrap>
  );
}

function CompanyMembersPanel({
  members,
  busy,
  error,
  canManage,
  inviterIsPlatformAdmin = true,
  onInvite,
  onRemove,
}: {
  members: CompanyMember[];
  busy: boolean;
  error: string | null;
  canManage: boolean;
  /** Only platform admins may assign the organization admin role. */
  inviterIsPlatformAdmin?: boolean;
  onInvite: (input: { email: string; role: string; send_invite_email: boolean }) => void | Promise<void>;
  onRemove: (member: CompanyMember) => void | Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [sendInviteEmail, setSendInviteEmail] = useState(false);

  useEffect(() => {
    if (!inviterIsPlatformAdmin) setRole("member");
  }, [inviterIsPlatformAdmin]);

  const canSubmit = useMemo(() => email.trim().length >= 3, [email]);

  const activeMembers = useMemo(() => members.filter((m) => m.status === "active"), [members]);
  const invitedMembers = useMemo(() => members.filter((m) => m.status === "invited"), [members]);

  return (
    <Card className="rounded-xl border border-neutral-200 shadow-sm">
      <CardHeader>
        <CardTitle>Members</CardTitle>
        <CardDescription>Active accounts and pending invitations for this organization.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 pt-0">
        {canManage ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 sm:items-end">
            <div className="space-y-1.5 sm:col-span-3">
              <label className={fieldLabel} htmlFor="invite-email">
                Email
              </label>
              <input
                id="invite-email"
                className={fieldInput}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="employee@abc.com"
                autoComplete="email"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-1">
              <label className={fieldLabel} htmlFor="invite-role">
                Role
              </label>
              <select
                id="invite-role"
                className={fieldSelect}
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="member">Member</option>
                {inviterIsPlatformAdmin ? <option value="admin">Admin</option> : null}
              </select>
            </div>
            <div className="sm:col-span-1">
              <Button
                className="w-full"
                disabled={busy || !canSubmit}
                onClick={async () => {
                  const effectiveRole = inviterIsPlatformAdmin ? role : "member";
                  await onInvite({
                    email: email.trim(),
                    role: effectiveRole,
                    send_invite_email: sendInviteEmail,
                  });
                  setEmail("");
                  setRole("member");
                  setSendInviteEmail(false);
                }}
              >
                {busy ? "Saving…" : "Add / Invite"}
              </Button>
            </div>
            <div className="flex items-start gap-2 sm:col-span-5">
              <input
                id="send-invite-email"
                type="checkbox"
                className="mt-1 size-4 shrink-0 rounded border-neutral-300"
                checked={sendInviteEmail}
                onChange={(e) => setSendInviteEmail(e.target.checked)}
              />
              <label htmlFor="send-invite-email" className="text-sm leading-snug text-neutral-700">
                Send invite email (uses Supabase Auth when mailer is configured). If unchecked, an account is still
                created and they can sign in once they have a password (e.g. reset link from your admin).
              </label>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
            You have member access. Ask a company admin to manage members.
          </div>
        )}

        {error ? <div className="text-sm font-medium text-red-600">{error}</div> : null}

        {canManage && members.length === 0 ? (
          <EmptyState
            title="No members yet"
            description="Add people by email. An account is created for them (no public signup). You can optionally send a Supabase invite email when your Auth mailer is configured."
            actions={
              <>
                <Button asChild size="sm">
                  <Link to="/compliance-items">Create template</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="border-neutral-200">
                  <Link to="/instances">View instances</Link>
                </Button>
              </>
            }
          />
        ) : null}

        {!canManage && members.length > 0 ? (
          <div className="space-y-5">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Active members</h3>
              {activeMembers.length === 0 ? (
                <EmptyState title="No active members" description="Your organization has not added members yet." />
              ) : (
                <MemberTable rows={activeMembers} busy={busy} onRemove={onRemove} />
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Invited</h3>
              {invitedMembers.length === 0 ? (
                <EmptyState title="No pending invites" description="Pending invitations will show here." />
              ) : (
                <MemberTable rows={invitedMembers} busy={busy} onRemove={onRemove} />
              )}
            </div>
          </div>
        ) : null}

        {canManage && members.length > 0 ? (
          <div className="space-y-5">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Active members</h3>
              {activeMembers.length === 0 ? (
                <EmptyState
                  title="No active members"
                  description='Invitations will appear under "Invited" until the person signs up.'
                  actions={
                    <Button asChild size="sm" variant="outline" className="border-neutral-200">
                      <Link to="/compliance-items">Set up templates</Link>
                    </Button>
                  }
                />
              ) : (
                <MemberTable rows={activeMembers} busy={busy} onRemove={onRemove} />
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Invited</h3>
              {invitedMembers.length === 0 ? (
                <EmptyState
                  title="No pending invites"
                  description="Add an email above to invite someone who does not have an account yet."
                />
              ) : (
                <MemberTable rows={invitedMembers} busy={busy} onRemove={onRemove} />
              )}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export { CompanyMembersPanel };

