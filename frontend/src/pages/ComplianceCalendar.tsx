import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import type { ComplianceInstance, ComplianceStatus } from "@/features/compliance-instances/types";
import { StatusBadge } from "@/features/compliance-instances/components/StatusBadge";
import { getActiveCompanyId, setActiveCompanyId } from "@/features/companies/activeCompany";
import type { Company } from "@/features/companies/types";
import { useAuth } from "@/features/auth/AuthProvider";
import { companiesService } from "@/services/companies";
import { complianceInstancesService } from "@/services/complianceInstances";
import { toApiError } from "@/services/http";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";
import { cn } from "@/lib/utils";

const CAL_SCOPE_KEY = "cdt.calendarCompanyScope";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const STATUS_DOT: Record<ComplianceStatus, string> = {
  overdue: "bg-red-500",
  pending: "bg-slate-400",
  in_progress: "bg-amber-500",
  submitted: "bg-neutral-400",
  verified: "bg-neutral-400",
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function dateKeyLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseDueKey(iso: string): string {
  if (!iso) return "";
  if (iso.length >= 10 && iso[4] === "-" && iso[7] === "-") return iso.slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return dateKeyLocal(d);
}

function buildMonthCells(year: number, monthIndex: number): Date[] {
  const first = new Date(year, monthIndex, 1);
  const startDow = first.getDay();
  const gridStart = new Date(year, monthIndex, 1 - startDow);
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    cells.push(d);
  }
  return cells;
}

function monthTitle(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleString(undefined, { month: "long", year: "numeric" });
}

function isOpenStatus(s: ComplianceInstance["status"]): boolean {
  return s === "pending" || s === "in_progress" || s === "overdue";
}

function isCompletedStatus(s: ComplianceInstance["status"]): boolean {
  return s === "submitted" || s === "verified";
}

function instanceLooksOverdue(inst: ComplianceInstance, dayKey: string, todayKey: string): boolean {
  if (inst.status === "overdue" || inst.is_overdue) return true;
  if (dayKey < todayKey && isOpenStatus(inst.status)) return true;
  return false;
}

function companyLabel(inst: ComplianceInstance, companies: Company[]): string {
  const nested = inst.compliance_item?.company?.name;
  if (nested) return nested;
  const cid = inst.compliance_item?.company_id;
  if (cid) return companies.find((c) => c.id === cid)?.name ?? "—";
  return "—";
}

function readInitialScope(isPlatformAdmin: boolean): "all" | string {
  try {
    const raw = sessionStorage.getItem(CAL_SCOPE_KEY);
    if (raw === "all" && isPlatformAdmin) return "all";
    if (raw && raw !== "all") return raw;
  } catch {
    /* ignore */
  }
  const active = getActiveCompanyId();
  return active ?? "";
}

export function ComplianceCalendarPage() {
  const today = useMemo(() => new Date(), []);
  const { me, isMeLoading } = useAuth();
  const isPlatformAdmin = Boolean(me?.is_platform_admin);

  const [cursor, setCursor] = useState(() => ({ y: today.getFullYear(), m: today.getMonth() }));
  const [calendarScope, setCalendarScope] = useState<"all" | string>("");
  const [drawerDay, setDrawerDay] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesService.list(),
  });
  const companies = companiesQuery.data ?? [];

  useEffect(() => {
    if (!companiesQuery.isSuccess || !companies.length || isMeLoading) return;
    setCalendarScope((prev) => {
      if (prev !== "") return prev;
      const init = readInitialScope(isPlatformAdmin);
      if (init === "all" && isPlatformAdmin) return "all";
      if (init && companies.some((c) => c.id === init)) return init;
      return companies[0].id;
    });
  }, [companiesQuery.isSuccess, companies, isMeLoading, isPlatformAdmin]);

  const effectiveScope = useMemo(() => {
    if (!companies.length) return "";
    if (!isPlatformAdmin && calendarScope === "all") {
      const active = getActiveCompanyId();
      if (active && companies.some((c) => c.id === active)) return active;
      return companies[0].id;
    }
    if (isPlatformAdmin) {
      if (calendarScope === "all") return "all";
      if (calendarScope === "") {
        try {
          if (sessionStorage.getItem(CAL_SCOPE_KEY) === "all") return "all";
        } catch {
          /* ignore */
        }
      }
      if (calendarScope && companies.some((c) => c.id === calendarScope)) return calendarScope;
      return companies[0].id;
    }
    if (calendarScope && companies.some((c) => c.id === calendarScope)) return calendarScope;
    const active = getActiveCompanyId();
    if (active && companies.some((c) => c.id === active)) return active;
    return companies[0].id;
  }, [companies, calendarScope, isPlatformAdmin]);

  const allCompaniesMode = isPlatformAdmin && effectiveScope === "all";

  const listCompanyId = allCompaniesMode ? undefined : (effectiveScope || undefined);

  const setScope = useCallback(
    (next: "all" | string) => {
      if (!isPlatformAdmin && next === "all") return;
      try {
        sessionStorage.setItem(CAL_SCOPE_KEY, next);
      } catch {
        /* ignore */
      }
      setCalendarScope(next);
      if (next !== "all" && next) {
        setActiveCompanyId(next);
      }
    },
    [isPlatformAdmin],
  );

  useEffect(() => {
    if (allCompaniesMode) return;
    if (effectiveScope && typeof effectiveScope === "string" && effectiveScope !== "all") {
      setActiveCompanyId(effectiveScope);
    }
  }, [allCompaniesMode, effectiveScope]);

  const monthStart = useMemo(
    () => new Date(cursor.y, cursor.m, 1, 0, 0, 0, 0),
    [cursor.y, cursor.m],
  );
  const monthEnd = useMemo(() => new Date(cursor.y, cursor.m + 1, 0, 23, 59, 59, 999), [cursor.y, cursor.m]);

  const instancesQuery = useQuery({
    queryKey: ["calendar-instances", listCompanyId ?? "all", cursor.y, cursor.m],
    queryFn: () =>
      complianceInstancesService.list({
        company_id: listCompanyId,
        due_after: monthStart.toISOString(),
        due_before: monthEnd.toISOString(),
      }),
    enabled: !companiesQuery.isLoading && companies.length > 0 && (!!listCompanyId || allCompaniesMode),
  });

  const todayKey = dateKeyLocal(today);

  const byDay = useMemo(() => {
    const map = new Map<string, ComplianceInstance[]>();
    for (const inst of instancesQuery.data ?? []) {
      const key = parseDueKey(inst.due_date);
      if (!key) continue;
      const arr = map.get(key) ?? [];
      arr.push(inst);
      map.set(key, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (a.compliance_item?.title ?? "").localeCompare(b.compliance_item?.title ?? ""));
    }
    return map;
  }, [instancesQuery.data]);

  const cells = useMemo(() => buildMonthCells(cursor.y, cursor.m), [cursor.y, cursor.m]);

  const cellTone = useCallback(
    (d: Date) => {
      const key = dateKeyLocal(d);
      const list = byDay.get(key) ?? [];
      if (!list.length) return null;
      const hasOverdue = list.some((inst) => instanceLooksOverdue(inst, key, todayKey));
      if (hasOverdue) return "overdue" as const;
      if (key === todayKey) return "today" as const;
      const allDone = list.length > 0 && list.every((i) => isCompletedStatus(i.status));
      if (allDone) return "completed" as const;
      return "neutral" as const;
    },
    [byDay, todayKey],
  );

  const drawerInstances = drawerDay ? byDay.get(drawerDay) ?? [] : [];

  useEffect(() => {
    if (!drawerDay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerDay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerDay]);

  return (
    <PageShell className="gap-6">
      <PageHeader
        title="Calendar"
        description="Deadlines from compliance instances for your selected scope. Showing items you have access to."
      />

      {companiesQuery.isError && (
        <PageBanner variant="error">{toApiError(companiesQuery.error).message}</PageBanner>
      )}
      {instancesQuery.isError && (
        <PageBanner variant="error">{toApiError(instancesQuery.error).message}</PageBanner>
      )}

      {!companiesQuery.isLoading && companies.length === 0 && (
        <Card className="rounded-xl border border-neutral-200 shadow-sm">
          <CardHeader>
            <CardTitle>No company</CardTitle>
            <CardDescription>Join or create an organization to see deadlines on the calendar.</CardDescription>
          </CardHeader>
        </Card>
      )}

      {companies.length > 0 && (
        <Card className="min-w-0 rounded-xl border border-neutral-200 shadow-sm">
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <CardTitle className="text-base">{monthTitle(cursor.y, cursor.m)}</CardTitle>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {isPlatformAdmin ? (
                <div className="flex min-w-0 items-center gap-2">
                  <label htmlFor="calendar-company-scope" className="sr-only">
                    Company scope
                  </label>
                  <select
                    id="calendar-company-scope"
                    className="max-w-[14rem] truncate rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-medium text-neutral-900 shadow-sm outline-none focus:border-neutral-300 focus:ring-2 focus:ring-neutral-900/5"
                    value={effectiveScope}
                    onChange={(e) => {
                      const v = e.target.value;
                      setScope(v === "all" ? "all" : v);
                    }}
                  >
                    <option value="all">All companies</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <span className="truncate text-xs font-medium text-neutral-500">
                  {companies.find((c) => c.id === effectiveScope)?.name ?? "Organization"}
                </span>
              )}
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-neutral-200"
                  aria-label="Previous month"
                  onClick={() =>
                    setCursor((c) => {
                      const nm = c.m - 1;
                      if (nm < 0) return { y: c.y - 1, m: 11 };
                      return { y: c.y, m: nm };
                    })
                  }
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-neutral-200"
                  onClick={() => setCursor({ y: today.getFullYear(), m: today.getMonth() })}
                >
                  Today
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-neutral-200"
                  aria-label="Next month"
                  onClick={() =>
                    setCursor((c) => {
                      const nm = c.m + 1;
                      if (nm > 11) return { y: c.y + 1, m: 0 };
                      return { y: c.y, m: nm };
                    })
                  }
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="min-w-0 pt-0">
            <div className="overflow-x-auto">
              <div className="min-w-[36rem]">
                <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                  {WEEKDAYS.map((d) => (
                    <div key={d} className="py-1.5">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="mt-0.5 grid grid-cols-7 gap-0.5">
                  {cells.map((d) => {
                    const key = dateKeyLocal(d);
                    const inMonth = d.getMonth() === cursor.m;
                    const list = byDay.get(key) ?? [];
                    const tone = cellTone(d);
                    const count = list.length;
                    const isToday = key === todayKey;

                    return (
                      <button
                        key={key + d.getTime()}
                        type="button"
                        disabled={count === 0}
                        onClick={() => count && setDrawerDay(key)}
                        className={cn(
                          "flex min-h-[4.25rem] min-w-0 flex-col rounded-lg border px-1 py-1 text-left transition-colors",
                          !inMonth && "opacity-40",
                          count === 0 && "cursor-default border-neutral-100 bg-neutral-50/50",
                          count > 0 &&
                            "cursor-pointer border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50",
                          isToday && inMonth && "ring-1 ring-blue-300/80",
                          isToday && count === 0 && inMonth && "border-blue-200 bg-blue-50/30",
                          tone === "overdue" && count > 0 && "border-red-200 bg-red-50/90",
                          tone === "today" && count > 0 && "border-blue-300 bg-blue-50/50",
                          tone === "completed" && count > 0 && "border-neutral-200 bg-neutral-100/80",
                          tone === "neutral" && count > 0 && "border-neutral-200 bg-white",
                        )}
                      >
                        <div className="flex min-w-0 items-center justify-between gap-0.5">
                          <span
                            className={cn(
                              "shrink-0 text-[11px] font-semibold tabular-nums leading-none",
                              inMonth ? "text-neutral-900" : "text-neutral-400",
                              isToday && "text-blue-700",
                            )}
                          >
                            {d.getDate()}
                          </span>
                          {count > 0 ? (
                            <span className="shrink-0 rounded bg-neutral-900/5 px-1 py-px text-[9px] font-semibold text-neutral-600">
                              {count}
                            </span>
                          ) : null}
                        </div>
                        {count > 0 ? (
                          <ul className="mt-0.5 min-w-0 space-y-0.5">
                            {list.slice(0, 2).map((inst) => (
                              <li key={inst.id} className="min-w-0" title={inst.compliance_item?.title}>
                                <div className="flex min-w-0 items-start gap-1">
                                  <span
                                    className={cn("mt-0.5 size-1.5 shrink-0 rounded-full", STATUS_DOT[inst.status])}
                                    aria-hidden
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[9px] font-medium leading-tight text-neutral-800">
                                      {inst.compliance_item?.title ?? "Item"}
                                    </div>
                                    {allCompaniesMode ? (
                                      <div className="truncate text-[8px] leading-tight text-neutral-500">
                                        {companyLabel(inst, companies)}
                                      </div>
                                    ) : null}
                                  </div>
                                </div>
                              </li>
                            ))}
                            {count > 2 ? (
                              <li className="pl-2 text-[9px] font-medium text-neutral-500">+{count - 2} more</li>
                            ) : null}
                          </ul>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {drawerDay && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            aria-label="Close drawer"
            onClick={() => setDrawerDay(null)}
          />
          <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-neutral-200 bg-white shadow-2xl shadow-slate-900/10">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-neutral-200 px-4 py-4">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-neutral-900">Due {drawerDay}</h2>
                <p className="text-sm text-neutral-500">{drawerInstances.length} instance(s)</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0 text-neutral-600"
                aria-label="Close"
                onClick={() => setDrawerDay(null)}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
              <ul className="space-y-2">
                {drawerInstances.map((inst) => (
                  <li
                    key={inst.id}
                    className="rounded-lg border border-neutral-200 bg-neutral-50/50 p-3 shadow-sm"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="truncate text-sm font-medium text-neutral-900">
                        {inst.compliance_item?.title ?? "Compliance item"}
                      </div>
                      <div className="text-xs text-neutral-600">{companyLabel(inst, companies)}</div>
                      <StatusBadge status={inst.status} showLateHint={inst.is_overdue} />
                    </div>
                    <Button size="sm" className="mt-3 w-full" asChild>
                      <Link to={`/instances/${inst.id}`}>Open</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </PageShell>
  );
}
