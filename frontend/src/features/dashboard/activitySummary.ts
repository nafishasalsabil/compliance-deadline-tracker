import type { DashboardActivityLog } from "@/services/dashboard";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  submitted: "Submitted",
  verified: "Verified",
  overdue: "Overdue",
};

const FIELD_LABEL: Record<string, string> = {
  title: "Title",
  description: "Description",
  frequency: "Recurrence",
  day_of_month: "Day of month",
  month_of_year: "Month of year",
  custom_interval_days: "Custom interval (days)",
  assigned_user_id: "Assigned user",
  is_active: "Active",
  company_id: "Company",
};

function statusLabel(value: unknown): string {
  if (typeof value !== "string") return String(value);
  return STATUS_LABEL[value] ?? value.replace(/_/g, " ");
}

function humanizeAction(action: string): string {
  const last = action.includes(".") ? action.slice(action.lastIndexOf(".") + 1) : action;
  return last
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

/** Readable lines from compliance_item.updated `changes` payload. */
function summarizeItemChanges(changes: Record<string, unknown> | undefined | null): string | null {
  if (!changes || typeof changes !== "object") return null;
  const keys = Object.keys(changes).filter((k) => changes[k] !== undefined);
  if (keys.length === 0) return null;
  const parts = keys.slice(0, 4).map((k) => {
    const label = FIELD_LABEL[k] ?? k.replace(/_/g, " ");
    const v = changes[k];
    let display: string;
    if (v === null || v === undefined) display = "cleared";
    else if (typeof v === "boolean") display = v ? "yes" : "no";
    else if (typeof v === "string") display = truncate(v, 48);
    else if (typeof v === "number") display = String(v);
    else display = "updated";
    return `${label}: ${display}`;
  });
  const extra = keys.length > 4 ? ` (+${keys.length - 4} more)` : "";
  return `${parts.join(" · ")}${extra}`;
}

export type ActivityPresentationKind = "instance" | "document" | "template" | "other";

export type ActivityFeedAccent = "upload" | "status" | "create" | "neutral";

export type ActivityPresentation = {
  kind: ActivityPresentationKind;
  accent: ActivityFeedAccent;
  title: string;
  detail: string | null;
};

/** Primary item label for feed (template title, file name, etc.). */
export function activityItemName(row: DashboardActivityLog): string | null {
  const meta = row.metadata_json ?? {};
  if (typeof meta.title === "string" && meta.title.trim()) return meta.title.trim();
  if (typeof meta.file_name === "string" && meta.file_name.trim()) return meta.file_name.trim();
  return null;
}

export function presentActivity(row: DashboardActivityLog): ActivityPresentation {
  const meta = row.metadata_json ?? {};

  switch (row.action) {
    case "compliance_instance.status_changed": {
      const from = statusLabel(meta.from);
      const to = statusLabel(meta.to);
      return {
        kind: "instance",
        accent: "status",
        title: "Status changed",
        detail: `${from} → ${to}.`,
      };
    }
    case "document.created": {
      const name = typeof meta.file_name === "string" ? meta.file_name : null;
      return {
        kind: "document",
        accent: "upload",
        title: "Document uploaded",
        detail: name ? `“${truncate(name, 80)}”` : "Attached to this deadline.",
      };
    }
    case "compliance_item.created": {
      const title = typeof meta.title === "string" ? meta.title : null;
      const freq = typeof meta.frequency === "string" ? meta.frequency.replace(/_/g, " ") : null;
      const bits = [title, freq].filter(Boolean);
      return {
        kind: "template",
        accent: "create",
        title: "Template created",
        detail: bits.length ? bits.join(" · ") : "A new compliance item template was added.",
      };
    }
    case "compliance_item.updated": {
      const changes = meta.changes as Record<string, unknown> | undefined;
      const summary = summarizeItemChanges(changes);
      return {
        kind: "template",
        accent: "neutral",
        title: "Template updated",
        detail: summary ?? "Saved changes to the compliance item.",
      };
    }
    default:
      return {
        kind: "other",
        accent: "neutral",
        title: humanizeAction(row.action),
        detail: null,
      };
  }
}
