import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dashboardService } from "@/services/dashboard";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

function StepRow({
  done,
  title,
  description,
  children,
}: {
  done: boolean;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-2.5">
      <div
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
          done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-neutral-200 bg-neutral-50 text-neutral-400",
        )}
        aria-hidden
      >
        {done ? <Check className="size-3.5" strokeWidth={2.5} /> : ""}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-neutral-900">{title}</div>
        <p className="text-xs text-neutral-600">{description}</p>
        {children ? <div className="mt-2 flex flex-wrap gap-2">{children}</div> : null}
      </div>
    </div>
  );
}

export function DashboardOnboarding({
  companyId,
  showOnboarding,
  hasTemplate,
  hasInstances,
  inviteDone,
  canManageInvites,
  onGenerated,
}: {
  companyId: string;
  showOnboarding: boolean;
  hasTemplate: boolean;
  hasInstances: boolean;
  inviteDone: boolean;
  canManageInvites: boolean;
  onGenerated: () => void;
}) {
  const qc = useQueryClient();
  const genMutation = useMutation({
    mutationFn: () => dashboardService.generateInstances(companyId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["dashboard-summary", companyId] }),
        qc.invalidateQueries({ queryKey: ["onboarding-instances-count", companyId] }),
        qc.invalidateQueries({ queryKey: ["company-members", companyId] }),
        qc.invalidateQueries({ queryKey: ["instances"] }),
      ]);
      onGenerated();
    },
  });

  if (!showOnboarding) return null;

  return (
    <Card className="rounded-xl border border-sky-200 bg-gradient-to-b from-sky-50/80 to-white shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Let&apos;s get you set up</CardTitle>
        <CardDescription>
          Finish these steps to start tracking deadlines. You can return here anytime from the dashboard.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/compliance-items">Create first compliance item</Link>
          </Button>
          {canManageInvites ? (
            <Button asChild variant="outline" size="sm" className="border-neutral-200">
              <Link to="/organization">Invite team member</Link>
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm" className="border-neutral-200">
              <Link to="/organization">Organization</Link>
            </Button>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Setup checklist</p>
          <StepRow
            done={hasTemplate}
            title="Create a template"
            description="Define a recurring compliance item for your company."
          >
            {!hasTemplate ? (
              <Button asChild size="sm" variant="outline" className="border-neutral-200">
                <Link to="/compliance-items">New template</Link>
              </Button>
            ) : null}
          </StepRow>
          <StepRow
            done={hasInstances}
            title="Generate instances"
            description="Create dated deadlines from your active templates (runs for the next year)."
          >
            {!hasInstances ? (
              <Button
                size="sm"
                variant="outline"
                className="border-neutral-200"
                disabled={!hasTemplate || genMutation.isPending}
                onClick={() => genMutation.mutate()}
              >
                {genMutation.isPending ? "Generating…" : "Generate instances"}
              </Button>
            ) : null}
          </StepRow>
          {canManageInvites ? (
            <StepRow
              done={inviteDone}
              title="Invite a member"
              description="Add teammates by email. They join after signing up with the same address."
            >
              {!inviteDone ? (
                <Button asChild size="sm" variant="outline" className="border-neutral-200">
                  <Link to="/organization">Invite</Link>
                </Button>
              ) : null}
            </StepRow>
          ) : null}
        </div>
        {genMutation.isError ? (
          <p className="text-xs font-medium text-red-600">Could not generate instances. Try again or check templates.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
