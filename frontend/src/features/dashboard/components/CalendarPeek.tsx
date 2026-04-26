import { Link } from "react-router-dom";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { dateKeyLocal, parseDueKey } from "@/features/dashboard/dashboardBounds";
import { complianceInstancesService } from "@/services/complianceInstances";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { cn } from "@/lib/utils";

export function CalendarPeek({ companyId }: { companyId: string }) {
  const start = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const end = useMemo(() => {
    const d = new Date(start);
    d.setDate(d.getDate() + 13);
    d.setHours(23, 59, 59, 999);
    return d;
  }, [start]);

  const peekQuery = useQuery({
    queryKey: ["dashboard-calendar-peek", companyId, start.toISOString()],
    queryFn: () =>
      complianceInstancesService.list({
        company_id: companyId,
        due_after: start.toISOString(),
        due_before: end.toISOString(),
      }),
    enabled: Boolean(companyId),
  });

  const days = useMemo(() => {
    const out: { key: string; count: number; label: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      out.push({
        key: dateKeyLocal(d),
        count: 0,
        label: d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" }),
      });
    }
    const map = new Map(out.map((x) => [x.key, x]));
    for (const inst of peekQuery.data ?? []) {
      const k = parseDueKey(inst.due_date);
      const cell = map.get(k);
      if (cell) cell.count += 1;
    }
    return out;
  }, [peekQuery.data, start]);

  const todayKey = dateKeyLocal(new Date());

  return (
    <Card className="rounded-xl border border-neutral-200 shadow-sm">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="text-base">Upcoming</CardTitle>
          <CardDescription>Next 7 days · click through to the calendar</CardDescription>
        </div>
        <Button variant="outline" size="sm" className="border-neutral-200" asChild>
          <Link to="/calendar">Open calendar</Link>
        </Button>
      </CardHeader>
      <CardContent className="pt-0">
        {peekQuery.isLoading ? (
          <p className="text-xs text-neutral-500">Loading…</p>
        ) : (
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((d) => (
              <Link
                key={d.key}
                to="/calendar"
                className={cn(
                  "flex min-h-[3.25rem] min-w-0 flex-col rounded-lg border px-1 py-1.5 text-center transition-colors hover:border-neutral-300 hover:bg-neutral-50",
                  d.key === todayKey ? "border-blue-300 ring-1 ring-blue-200" : "border-neutral-200 bg-white",
                )}
              >
                <span className="text-[10px] font-medium text-neutral-500">{d.label}</span>
                <span className="mt-0.5 text-sm font-semibold tabular-nums text-neutral-900">{d.count || "—"}</span>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
