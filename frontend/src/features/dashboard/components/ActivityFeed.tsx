import type { DashboardActivityLog } from "@/services/dashboard";
import { activityItemName, presentActivity, type ActivityFeedAccent } from "@/features/dashboard/activitySummary";
import { cn } from "@/lib/utils";
import { CheckCircle2, FileUp, Plus, RefreshCcw } from "lucide-react";

function formatWhen(iso: string): { primary: string; title: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return { primary: iso, title: iso };
  const now = Date.now();
  const diffMs = now - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  let primary: string;
  if (mins < 1) primary = "Just now";
  else if (mins < 60) primary = `${mins}m ago`;
  else if (hours < 24) primary = `${hours}h ago`;
  else if (days < 7) primary = `${days}d ago`;
  else primary = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { primary, title: d.toLocaleString() };
}

function actorLabel(row: DashboardActivityLog): string | null {
  if (row.user?.email) return row.user.email;
  if (row.user_id) return `User ${row.user_id.slice(0, 8)}…`;
  return null;
}

function FeedIcon({ accent }: { accent: ActivityFeedAccent }) {
  const base =
    "flex size-8 shrink-0 items-center justify-center rounded-full border shadow-sm ring-1 ring-black/[0.03]";

  const tone =
    accent === "upload"
      ? "border-sky-100 bg-sky-50 text-sky-700"
      : accent === "status"
        ? "border-emerald-100 bg-emerald-50 text-emerald-700"
        : accent === "create"
          ? "border-neutral-200 bg-neutral-50 text-neutral-700"
          : "border-neutral-200 bg-white text-neutral-600";

  const Icon =
    accent === "upload"
      ? FileUp
      : accent === "status"
        ? RefreshCcw
        : accent === "create"
          ? Plus
          : CheckCircle2;

  return (
    <span className={cn(base, tone)} aria-hidden>
      <Icon className="size-4" strokeWidth={1.75} />
    </span>
  );
}

export function ActivityFeed({ rows }: { rows: DashboardActivityLog[] }) {
  return (
    <ul className="relative">
      {rows.map((row, index) => {
        const pres = presentActivity(row);
        const item = activityItemName(row);
        const when = formatWhen(row.created_at);
        const actor = actorLabel(row);
        const isLast = index === rows.length - 1;

        return (
          <li key={row.id} className="relative flex gap-3">
            <div className="flex flex-col items-center">
              <FeedIcon accent={pres.accent} />
              {!isLast ? <span className="mt-2 w-px flex-1 min-h-[1.25rem] bg-neutral-200" aria-hidden /> : null}
            </div>
            <div className={cn("min-w-0 flex-1 pb-5", isLast && "pb-0")}>
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-semibold leading-snug text-neutral-900">{pres.title}</p>
                <time className="shrink-0 text-xs tabular-nums text-neutral-500" dateTime={row.created_at} title={when.title}>
                  {when.primary}
                </time>
              </div>
              {item ? (
                <p className="mt-1 text-xs font-medium leading-snug text-neutral-800">{item}</p>
              ) : null}
              {pres.detail ? (
                <p className="mt-1 text-sm leading-relaxed text-neutral-600">{pres.detail}</p>
              ) : null}
              {actor ? (
                <p className="mt-1.5 text-xs text-neutral-500">
                  <span className="text-neutral-400">By </span>
                  {actor}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
