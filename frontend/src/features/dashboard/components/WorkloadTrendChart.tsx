import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DashboardTrendPoint } from "@/services/dashboard";

function prettyDayLabel(isoDay: string): string {
  // isoDay is YYYY-MM-DD (UTC bucket). Render compact for axis.
  const d = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(d.valueOf())) return isoDay;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function tooltipLabel(label: unknown): string {
  const isoDay = typeof label === "string" ? label : "";
  const d = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(d.valueOf())) return isoDay;
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

export function WorkloadTrendChart({ rows }: { rows: DashboardTrendPoint[] }) {
  return (
    <div className="h-56 w-full sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="dueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.05} />
            </linearGradient>
            <linearGradient id="completedFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#34d399" stopOpacity={0.05} />
            </linearGradient>
            <linearGradient id="overdueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#fb7185" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#fb7185" stopOpacity={0.05} />
            </linearGradient>
          </defs>

          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis
            dataKey="date"
            tickFormatter={prettyDayLabel}
            minTickGap={16}
            tick={{ fontSize: 11, fill: "#6b7280" }}
            axisLine={{ stroke: "#e5e7eb" }}
            tickLine={{ stroke: "#e5e7eb" }}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#6b7280" }}
            axisLine={{ stroke: "#e5e7eb" }}
            tickLine={{ stroke: "#e5e7eb" }}
            width={34}
            allowDecimals={false}
          />
          <Tooltip
            labelFormatter={tooltipLabel}
            contentStyle={{
              borderRadius: 12,
              borderColor: "#e5e7eb",
              boxShadow: "0 10px 25px rgba(0,0,0,0.08)",
            }}
            itemStyle={{ fontSize: 12 }}
            labelStyle={{ fontSize: 12, fontWeight: 600, color: "#111827" }}
          />

          <Area
            type="monotone"
            dataKey="overdue_count"
            name="Overdue"
            stroke="#fb7185"
            strokeWidth={2}
            fill="url(#overdueFill)"
            stackId="1"
          />
          <Area
            type="monotone"
            dataKey="due_count"
            name="Due"
            stroke="#38bdf8"
            strokeWidth={2}
            fill="url(#dueFill)"
            stackId="1"
          />
          <Area
            type="monotone"
            dataKey="completed_count"
            name="Completed"
            stroke="#34d399"
            strokeWidth={2}
            fill="url(#completedFill)"
            stackId="2"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

