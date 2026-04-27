import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@/features/auth/AuthProvider";
import { supabase } from "@/features/auth/supabaseClient";
import { getActiveCompanyId } from "@/features/companies/activeCompany";
import { companiesService } from "@/services/companies";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { fieldLabel } from "@/lib/form-classes";
import { cn } from "@/lib/utils";

const PASSWORD_SETUP_FLAG = "needs_password_setup";

function initialFromEmail(email: string): string {
  const ch = email.trim().charAt(0);
  return ch ? ch.toUpperCase() : "U";
}

export function ProfilePage() {
  const navigate = useNavigate();
  const { me } = useAuth();
  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });
  const companies = companiesQuery.data ?? [];

  const activeCompany = useMemo(() => {
    const id = getActiveCompanyId();
    if (id) {
      const found = companies.find((c) => c.id === id);
      if (found) return found;
    }
    return companies[0] ?? null;
  }, [companies]);

  const roleLabel = useMemo(() => {
    if (me?.is_platform_admin) return "Platform admin";
    const r = activeCompany?.current_user_role;
    if (r === "admin") return "Admin";
    if (r === "member") return "Member";
    return "—";
  }, [me?.is_platform_admin, activeCompany?.current_user_role]);

  const email = me?.email ?? "—";

  return (
    <PageShell className="gap-6">
      <PageHeader title="Profile" description="Your account and organization context." />

      <Card className="rounded-xl border border-neutral-200 shadow-sm">
        <CardHeader>
          <div className="flex items-start gap-4">
            <div
              className={cn(
                "flex size-14 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-lg font-semibold text-neutral-700 ring-1 ring-neutral-200",
              )}
              aria-hidden
            >
              {initialFromEmail(email)}
            </div>
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-lg">Account</CardTitle>
              <CardDescription>Signed in as {email}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <div className={fieldLabel}>Email</div>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900">{email}</div>
          </div>
          <div className="space-y-1.5">
            <div className={fieldLabel}>Role</div>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900">{roleLabel}</div>
          </div>
          <div className="space-y-1.5">
            <div className={fieldLabel}>Company</div>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900">
              {activeCompany?.name ?? "—"}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-neutral-100 pt-5">
            <Button
              onClick={() => {
                // If the user got here from a provisioning email, we expect them to set a password now.
                // The reset page clears this flag after success.
                try {
                  window.localStorage.setItem(PASSWORD_SETUP_FLAG, "1");
                } catch {
                  // ignore
                }
                navigate("/reset-password");
              }}
            >
              Reset password
            </Button>
            <Button
              variant="outline"
              className="border-neutral-200"
              onClick={() => {
                void supabase.auth.signOut().then(() => navigate("/login", { replace: true }));
              }}
            >
              Log out
            </Button>
            <Button variant="ghost" className="text-neutral-600" onClick={() => navigate(-1)}>
              Back
            </Button>
          </div>
        </CardContent>
      </Card>
    </PageShell>
  );
}
