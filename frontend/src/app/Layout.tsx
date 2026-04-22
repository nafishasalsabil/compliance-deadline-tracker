import { Link, NavLink, Outlet } from "react-router-dom";

import { supabase } from "@/features/auth/supabaseClient";
import { Button } from "@/shared/ui/button";
import { cn } from "@/lib/utils";

const navBase =
  "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/20";

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    navBase,
    isActive
      ? "bg-white/[0.1] text-white shadow-sm ring-1 ring-white/10"
      : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100",
  );
}

const navSecondary = "text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500 px-3 mb-1.5 mt-5 first:mt-0";

export function Layout() {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="flex w-64 shrink-0 flex-col border-r border-neutral-800 bg-[#0B0F19]">
        <div className="border-b border-white/[0.08] px-4 py-5">
          <Link to="/dashboard" className="block outline-none focus-visible:ring-2 focus-visible:ring-white/25 rounded-md">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Workspace</div>
            <div className="mt-1 text-base font-semibold tracking-tight text-white">Compliance Tracker</div>
            <p className="mt-1 text-xs leading-snug text-neutral-500">Deadline visibility</p>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col px-3 py-4" aria-label="Main">
          <div className={navSecondary}>Overview</div>
          <NavLink to="/dashboard" className={navClass} end>
            Dashboard
          </NavLink>

          <div className={navSecondary}>Directory</div>
          <NavLink to="/companies" className={navClass}>
            Companies
          </NavLink>
          <NavLink to="/compliance-items" className={navClass}>
            Compliance items
          </NavLink>
          <NavLink to="/instances" className={navClass}>
            Instances
          </NavLink>
          <NavLink to="/calendar" className={navClass}>
            Calendar
          </NavLink>
        </nav>

        <div className="mt-auto border-t border-white/[0.08] px-4 py-3 text-[11px] text-neutral-600">
          Signed in securely
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col gap-4 px-4 py-4 sm:px-5 sm:py-5">
          <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3 shadow-sm">
            <span className="text-xs font-medium uppercase tracking-wide text-neutral-500">Session</span>
            <Button variant="outline" size="sm" className="border-neutral-200 text-neutral-800" onClick={() => supabase.auth.signOut()}>
              Sign out
            </Button>
          </header>

          <main className="min-h-[min(72vh,760px)] flex-1 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
