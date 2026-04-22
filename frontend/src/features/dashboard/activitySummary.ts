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

function summarizeUnknownMetadata(meta: Record<string, unknown>): string | null {
  if (!meta || Object.keys(meta).length === 0) return null;
  const entries = Object.entries(meta).filter(([, v]) => v !== undefined && v !== null);
  if (entries.length === 0) return null;
  const primitives = entries.filter(
    ([, v]) => typeof v === "string" || typeof v === "number" || typeof v === "boolean",
  );
  if (primitives.length >= 1 && primitives.length === entries.length) {
    return primitives
      .slice(0, 3)
      .map(([k, v]) => `${FIELD_LABEL[k] ?? k}: ${typeof v === "string" ? truncate(v, 40) : String(v)}`)
      .join(" · ");
  }
  if (primitives.length > 0) {
    return primitives
      .slice(0, 2)
      .map(([k, v]) => `${FIELD_LABEL[k] ?? k}: ${typeof v === "string" ? truncate(v, 36) : String(v)}`)
      .join(" · ");
  }
  return `${entries.length} detail field${entries.length > 1 ? "s" : ""} recorded.`;
}

export type ActivityPresentationKind = "instance" | "document" | "template" | "other";

export type ActivityPresentation = {
  kind: ActivityPresentationKind;
  title: string;
  detail: string | null;
};

export function presentActivity(row: DashboardActivityLog): ActivityPresentation {
  const meta = row.metadata_json ?? {};

  switch (row.action) {
    case "compliance_instance.status_changed": {
      const from = statusLabel(meta.from);
      const to = statusLabel(meta.to);
      return {
        kind: "instance",
        title: "Instance status updated",
        detail: `Workflow: ${from} → ${to}.`,
      };
    }
    case "document.created": {
      const name = typeof meta.file_name === "string" ? meta.file_name : null;
      return {
        kind: "document",
        title: "Evidence attached",
        detail: name
          ? `File “${truncate(name, 80)}” linked to this deadline.`
          : "A document was linked to this compliance instance.",
      };
    }
    case "compliance_item.created": {
      const title = typeof meta.title === "string" ? meta.title : null;
      const freq = typeof meta.frequency === "string" ? meta.frequency.replace(/_/g, " ") : null;
      const bits = [title, freq].filter(Boolean);
      return {
        kind: "template",
        title: "Template created",
        detail: bits.length ? bits.join(" · ") : "A new compliance item template was added.",
      };
    }
    case "compliance_item.updated": {
      const changes = meta.changes as Record<string, unknown> | undefined;
      const summary = summarizeItemChanges(changes);
      return {
        kind: "template",
        title: "Template updated",
        detail: summary ?? "Saved changes to the compliance item.",
      };
    }
    default:
      return {
        kind: "other",
        title: humanizeAction(row.action),
        detail: summarizeUnknownMetadata(meta as Record<string, unknown>),
      };
  }
}
