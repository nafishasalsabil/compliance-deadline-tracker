import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Activity, Building2, CalendarDays, ClipboardList, LayoutDashboard, ListChecks, LogOut } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/features/auth/supabaseClient";
import { getCurrentUser } from "@/features/auth/currentUser";
import { Button } from "@/shared/ui/button";
import { LogoMark } from "@/shared/ui/LogoMark";
import { cn } from "@/lib/utils";
import { useAuth } from "@/features/auth/AuthProvider";
import { companiesService } from "@/services/companies";
import { getActiveCompanyId } from "@/features/companies/activeCompany";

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
  const { me, isMeLoading } = useAuth();
  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
    enabled: !isMeLoading && !!me && !me.is_platform_admin,
  });
  const companies = companiesQuery.data ?? [];
  const activeRole = (() => {
    if (me?.is_platform_admin) return "platform_admin";
    const activeId = getActiveCompanyId();
    const active = activeId ? companies.find((c) => c.id === activeId) : companies[0];
    return active?.current_user_role ?? null;
  })();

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
            to="/dashboard"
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
          <NavLink to="/dashboard" className={navClass} end>
            <LayoutDashboard className="size-4 shrink-0" strokeWidth={1.75} />
            Dashboard
          </NavLink>

          <div className={navSection}>Organization</div>
          {activeRole === "platform_admin" ? (
            <>
              <NavLink to="/companies" className={navClass}>
                <Building2 className="size-4 shrink-0" strokeWidth={1.75} />
                Organizations
              </NavLink>
              <NavLink to="/activity" className={navClass}>
                <Activity className="size-4 shrink-0" strokeWidth={1.75} />
                Activity
              </NavLink>
            </>
          ) : activeRole === "admin" ? (
            <>
              <NavLink to="/organization" className={navClass}>
                <Building2 className="size-4 shrink-0" strokeWidth={1.75} />
                Organization settings
              </NavLink>
              <NavLink to="/activity" className={navClass}>
                <Activity className="size-4 shrink-0" strokeWidth={1.75} />
                Activity
              </NavLink>
            </>
          ) : null}

          <div className={navSection}>Work</div>
          <NavLink to="/compliance-items" className={navClass}>
            <ClipboardList className="size-4 shrink-0" strokeWidth={1.75} />
            Compliance items
          </NavLink>
          <NavLink to="/instances" className={navClass}>
            <ListChecks className="size-4 shrink-0" strokeWidth={1.75} />
            Instances
          </NavLink>
          <NavLink to="/calendar" className={navClass}>
            <CalendarDays className="size-4 shrink-0" strokeWidth={1.75} />
            Calendar
          </NavLink>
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
