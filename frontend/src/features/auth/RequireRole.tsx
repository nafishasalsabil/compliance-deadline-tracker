import React, { useMemo } from "react";
import { Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "./AuthProvider";
import { companiesService } from "@/services/companies";
import { getActiveCompanyId } from "@/features/companies/activeCompany";

function useActiveCompanyRole() {
  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });

  const activeRole = useMemo(() => {
    const companies = companiesQuery.data ?? [];
    const activeId = getActiveCompanyId();
    const active = activeId ? companies.find((c) => c.id === activeId) : companies[0];
    return active?.current_user_role ?? null;
  }, [companiesQuery.data]);

  return { ...companiesQuery, activeRole };
}

export function RequirePlatformAdmin({ children }: { children: React.ReactNode }) {
  const { me, isMeLoading } = useAuth();
  if (isMeLoading) return <div className="p-6">Loading…</div>;
  if (!me?.is_platform_admin) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export function RequireOrgAdmin({ children }: { children: React.ReactNode }) {
  const { me, isMeLoading } = useAuth();
  const { isLoading, activeRole } = useActiveCompanyRole();

  if (isMeLoading || isLoading) return <div className="p-6">Loading…</div>;
  if (me?.is_platform_admin) return <>{children}</>;
  if (activeRole !== "admin") return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

