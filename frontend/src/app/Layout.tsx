import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { BookCopy, LayoutDashboard, LogOut, Shield, UserCheck, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/features/auth/supabaseClient";
import { getCurrentUser } from "@/features/auth/currentUser";
import { Button } from "@/shared/ui/button";
import { LogoMark } from "@/shared/ui/LogoMark";
import { cn } from "@/lib/utils";
import { useAuth } from "@/features/auth/AuthProvider";
import { useFirm } from "@/features/firm/FirmProvider";
import { companiesService } from "@/services/companies";
import { clearActiveCompanyId, getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import { getFirmCompanies } from "@/services/firms";

const navBase =
  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/20";

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    navBase,
    isActive
      ? "bg-white/[0.12] text-white shadow-inner ring-1 ring-white/10"
      : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100",
  );
}

const navSection =
  "mb-1.5 mt-4 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500 first:mt-0";

const subNavBase =
  "flex items-center gap-3 rounded-xl px-5 py-2 text-[12px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/20";

function subNavClass({ isActive }: { isActive: boolean }) {
  return cn(
    subNavBase,
    isActive
      ? "bg-white/[0.10] text-white shadow-inner ring-1 ring-white/10 border-l-2 border-white/10 pl-[calc(1rem-8px)]"
      : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100",
  );
}

function initialFromEmail(email: string): string {
  const ch = email.trim().charAt(0);
  return ch ? ch.toUpperCase() : "U";
}

function roleLabel(role: string | null): string {
  switch (role) {
    case "platform_admin":
      return "Platform admin";
    case "admin":
      return "Admin";
    case "member":
      return "Member";
    default:
      return "Member";
  }
}

export function Layout() {
  const [email, setEmail] = useState<string>("");
  const location = useLocation();
  const { me, isMeLoading } = useAuth();
  const { firmId, isPlatformAdmin, role: firmMembershipRole } = useFirm();
  const dashboardHref = firmId ? `/firm/${encodeURIComponent(firmId)}/dashboard` : isPlatformAdmin ? "/admin/firms" : "/dashboard";
  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
    enabled: !isMeLoading && !!me && !me.is_platform_admin,
  });
  const companies = companiesQuery.data ?? [];
  const firmClientsQuery = useQuery({
    queryKey: ["firm-clients-nav", firmId],
    queryFn: () => getFirmCompanies(firmId as string),
    enabled: !!firmId,
  });
  const firmClients = firmClientsQuery.data ?? [];
  const activeClientId = useMemo(() => {
    const m = location.pathname.match(/^\/firm\/[^/]+\/client\/([^/]+)/);
    return m?.[1] ?? null;
  }, [location.pathname]);

  const inClientContext = useMemo(() => {
    if (activeClientId) return true;
    // Client-scoped pages that use the "active company" selection.
    return (
      location.pathname === "/compliance-items" ||
      location.pathname === "/instances" ||
      location.pathname === "/calendar"
    );
  }, [activeClientId, location.pathname]);

  // Sidebar expansion should not collapse when user navigates away from
  // /firm/:firmId/client/:companyId (e.g. to /compliance-items).
  // Instead we keep a stateful expanded client, seeded from the URL or the
  // previously selected company.
  const [expandedClientId, setExpandedClientId] = useState<string | null>(() => activeClientId ?? getActiveCompanyId());

  useEffect(() => {
    // Only update expansion when we are on the client card route.
    // Navigating to /compliance-items, /instances, /calendar should keep
    // the previously expanded client open.
    if (!activeClientId) return;
    setExpandedClientId(activeClientId);
  }, [activeClientId]);

  useEffect(() => {
    // If the user navigates away from client-scoped views, do not keep a client
    // visually highlighted/expanded in the sidebar.
    if (inClientContext) return;
    setExpandedClientId(null);
  }, [inClientContext]);
  const activeRole = (() => {
    if (me?.is_platform_admin) return "platform_admin";
    const activeId = getActiveCompanyId();
    const active = activeId ? companies.find((c) => c.id === activeId) : companies[0];
    return active?.current_user_role ?? null;
  })();

  const canViewStaffNav = Boolean(isPlatformAdmin || firmMembershipRole === "owner" || firmMembershipRole === "manager");

  useEffect(() => {
    getCurrentUser().then((user) => setEmail(user?.email ?? ""));
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <aside
        className="fixed left-0 top-0 z-40 flex h-screen w-64 shrink-0 flex-col border-r border-neutral-800 bg-[#0B0F19]"
        aria-label="Application"
      >
        <div className="shrink-0 border-b border-white/[0.08] px-4 py-4">
          <Link
            to={dashboardHref}
            className="block"
          >
            <div className="flex items-start gap-3">
              <LogoMark className="mt-0.5 text-white" size={30} />
              <div className="min-w-0">
                <div className="mt-0.5 text-base font-semibold tracking-tight text-white">Compliance Tracker</div>
              </div>
            </div>
          </Link>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-label="Main">
          <div className={navSection}>Overview</div>
          <NavLink
            to={dashboardHref}
            className={navClass}
            end
            onClick={() => {
              // Dashboard (especially firm dashboard) should not keep a sticky "active client"
              // selection; it confuses users when they navigate away from a client.
              clearActiveCompanyId();
              setExpandedClientId(null);
            }}
          >
            <LayoutDashboard className="size-4 shrink-0" strokeWidth={1.75} />
            Dashboard
          </NavLink>
          {firmId ? (
            <>
              <div className={navSection}>Firm</div>
              <NavLink to={`/firm/${encodeURIComponent(firmId)}/clients`} className={navClass}>
                <Users className="size-4 shrink-0" strokeWidth={1.75} />
                Clients
              </NavLink>
              {canViewStaffNav ? (
                <NavLink to={`/firm/${encodeURIComponent(firmId)}/staff`} className={navClass}>
                  <UserCheck className="size-4 shrink-0" strokeWidth={1.75} />
                  Staff
                </NavLink>
              ) : null}
              <NavLink to={`/firm/${encodeURIComponent(firmId)}/templates`} className={navClass}>
                <BookCopy className="size-4 shrink-0" strokeWidth={1.75} />
                Templates
              </NavLink>

              <div className={navSection}>Active client</div>
              <div className="space-y-1">
                {firmClientsQuery.isLoading ? (
                  <div className="px-3 text-xs text-neutral-500">Loading clients…</div>
                ) : null}
                {firmClients.slice(0, 8).map((c) => {
                  const isClientActive = inClientContext && expandedClientId === c.id;
                  return (
                    <div key={c.id}>
                      <NavLink
                        to={`/firm/${encodeURIComponent(firmId)}/client/${encodeURIComponent(c.id)}`}
                        className={({ isActive }) =>
                          cn(
                            navBase,
                            "w-full justify-between",
                            isActive || isClientActive
                              ? "bg-white/[0.12] text-white shadow-inner ring-1 ring-white/10"
                              : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100",
                          )
                        }
                        onClick={() => {
                          setExpandedClientId(c.id);
                          setActiveCompanyId(c.id);
                        }}
                      >
                        <span className="truncate">{c.name}</span>
                        <button
                          type="button"
                          className={cn(
                            "ml-3 inline-block transform rounded px-1 py-0.5 transition-transform duration-200",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20",
                            isClientActive ? "rotate-90" : "rotate-0",
                          )}
                          aria-label={isClientActive ? "Collapse client menu" : "Expand client menu"}
                          aria-expanded={isClientActive}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setExpandedClientId((prev) => (prev === c.id ? null : c.id));
                            setActiveCompanyId(c.id);
                          }}
                        >
                          ›
                        </button>
                      </NavLink>

                      <div
                        className={cn(
                          "mt-1 overflow-hidden transition-all duration-200 ease-out",
                          isClientActive ? "max-h-60 opacity-100" : "max-h-0 opacity-0 pointer-events-none",
                        )}
                      >
                        <div className="space-y-1 pl-4 text-sm">
                          <NavLink
                            to="/compliance-items"
                            className={subNavClass}
                            onClick={() => {
                              setActiveCompanyId(c.id);
                              setExpandedClientId(c.id);
                            }}
                          >
                            Compliance items
                          </NavLink>
                          <NavLink
                            to="/instances"
                            className={subNavClass}
                            onClick={() => {
                              setActiveCompanyId(c.id);
                              setExpandedClientId(c.id);
                            }}
                          >
                            Instances
                          </NavLink>
                          <NavLink
                            to="/calendar"
                            className={subNavClass}
                            onClick={() => {
                              setActiveCompanyId(c.id);
                              setExpandedClientId(c.id);
                            }}
                          >
                            Calendar
                          </NavLink>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}

          {isPlatformAdmin ? (
            <>
              <div className={navSection}>Admin</div>
              <NavLink to="/admin/firms" className={navClass}>
                <Shield className="size-4 shrink-0" strokeWidth={1.75} />
                Firms
              </NavLink>
            </>
          ) : null}
        </nav>

        <div className="shrink-0 border-t border-white/[0.1] bg-[#0B0F19] px-3 py-4">
          <Link
            to="/profile"
            className="flex min-w-0 items-start gap-3 rounded-lg px-1 py-1 hover:bg-white/[0.06]"
            aria-label="Open profile"
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-xs font-semibold text-white ring-1 ring-white/[0.12]">
              {initialFromEmail(email)}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <div className="truncate text-xs font-semibold text-white">{email || "Signed in"}</div>
              <div className="mt-0.5 truncate text-[11px] font-medium text-neutral-400">
                {roleLabel(activeRole)}
              </div>
            </div>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 w-full justify-start gap-2 bg-white/[0.03] text-neutral-200 hover:bg-white/[0.06] hover:text-white"
            onClick={() => void supabase.auth.signOut()}
          >
            <LogOut className="size-4 shrink-0" strokeWidth={1.75} />
            Sign out
          </Button>
        </div>
      </aside>

      <div className="ml-64 min-h-screen min-w-0 w-[calc(100vw-16rem)] max-w-full overflow-x-hidden">
        <div className="mx-auto min-w-0 max-w-6xl px-6 py-6">
          <main className="min-h-[calc(100vh-3rem)] min-w-0 overflow-x-hidden rounded-xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
