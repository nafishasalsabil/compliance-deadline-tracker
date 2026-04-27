import { useEffect, useMemo, useState } from "react";

import type { ComplianceFrequency, ComplianceItem } from "../types";
import { fieldHelper, fieldInput, fieldLabel, fieldSelect, fieldTextarea } from "@/lib/form-classes";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

type FormState = {
  company_id: string;
  title: string;
  description: string;
  frequency: ComplianceFrequency;
  day_of_month: string;
  month_of_year: string;
  custom_interval_days: string;
  assigned_user_id: string;
};

type FormErrors = Partial<Record<keyof FormState, string>> & { form?: string };

function toInitialState(mode: "create" | "edit", companyId: string, item?: ComplianceItem | null): FormState {
  if (mode === "edit" && item) {
    return {
      company_id: item.company_id,
      title: item.title,
      description: item.description ?? "",
      frequency: item.frequency,
      day_of_month: item.day_of_month?.toString() ?? "",
      month_of_year: item.month_of_year?.toString() ?? "",
      custom_interval_days: item.custom_interval_days?.toString() ?? "",
      assigned_user_id: item.assigned_user_id ?? "",
    };
  }
  return {
    company_id: companyId,
    title: "",
    description: "",
    frequency: "monthly",
    day_of_month: "15",
    month_of_year: "12",
    custom_interval_days: "30",
    assigned_user_id: "",
  };
}

export function ComplianceItemFormPanel({
  mode,
  defaultCompanyId,
  item,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  mode: "create" | "edit";
  defaultCompanyId: string;
  item?: ComplianceItem | null;
  busy: boolean;
  error: string | null;
  onSubmit: (input: {
    company_id: string;
    title: string;
    description: string | null;
    frequency: ComplianceFrequency;
    day_of_month?: number | null;
    month_of_year?: number | null;
    custom_interval_days?: number | null;
    assigned_user_id?: string | null;
  }) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const initial = useMemo(() => toInitialState(mode, defaultCompanyId, item), [mode, defaultCompanyId, item]);
  const [s, setS] = useState<FormState>(initial);
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});

  useEffect(() => {
    setS(initial);
    setFieldErrors({});
  }, [initial]);

  const scheduleFields = useMemo(() => {
    if (s.frequency === "custom") {
      return { day: null, month: null, interval: s.custom_interval_days };
    }
    if (s.frequency === "yearly") {
      return { day: s.day_of_month, month: s.month_of_year, interval: null };
    }
    return { day: s.day_of_month, month: null, interval: null };
  }, [s.frequency, s.custom_interval_days, s.day_of_month, s.month_of_year]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setS((p) => ({ ...p, [key]: value }));
    setFieldErrors((e) => {
      if (!e[key]) return e;
      const { [key]: _removed, ...rest } = e;
      return rest;
    });
  }

  function validate(): FormErrors {
    const e: FormErrors = {};
    const companyId = s.company_id.trim();
    const title = s.title.trim();

    if (!companyId) e.company_id = "Company id is required.";
    if (!title) e.title = "Title is required.";

    if (s.frequency === "custom") {
      const n = Number(s.custom_interval_days);
      if (!Number.isFinite(n) || n < 1) e.custom_interval_days = "Custom interval must be a positive number of days.";
    } else if (s.frequency === "yearly") {
      const d = Number(s.day_of_month);
      const m = Number(s.month_of_year);
      if (!Number.isFinite(d) || d < 1 || d > 31) e.day_of_month = "Day of month must be 1–31.";
      if (!Number.isFinite(m) || m < 1 || m > 12) e.month_of_year = "Month of year must be 1–12.";
    } else {
      const d = Number(s.day_of_month);
      if (!Number.isFinite(d) || d < 1 || d > 31) e.day_of_month = "Day of month must be 1–31.";
    }

    return e;
  }

  function submit() {
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const title = s.title.trim();

    const payload: any = {
      company_id: s.company_id.trim(),
      title,
      description: s.description.trim() ? s.description.trim() : null,
      frequency: s.frequency,
      assigned_user_id: s.assigned_user_id.trim() ? s.assigned_user_id.trim() : null,
    };

    if (s.frequency === "custom") {
      const n = Number(scheduleFields.interval);
      payload.custom_interval_days = Number.isFinite(n) && n > 0 ? n : null;
      payload.day_of_month = null;
      payload.month_of_year = null;
    } else if (s.frequency === "yearly") {
      const d = Number(scheduleFields.day);
      const m = Number(scheduleFields.month);
      payload.day_of_month = Number.isFinite(d) ? d : null;
      payload.month_of_year = Number.isFinite(m) ? m : null;
      payload.custom_interval_days = null;
    } else {
      const d = Number(scheduleFields.day);
      payload.day_of_month = Number.isFinite(d) ? d : null;
      payload.month_of_year = null;
      payload.custom_interval_days = null;
    }

    onSubmit(payload);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{mode === "create" ? "Create compliance item" : "Edit compliance item"}</CardTitle>
        <CardDescription>Templates that generate recurring instances.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Identity</h4>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label className={fieldLabel}>Company ID</label>
            <input
              className={`${fieldInput} font-mono text-xs`}
              value={s.company_id}
              onChange={(e) => setField("company_id", e.target.value)}
              disabled
            />
            <p className={fieldHelper}>This template will be created for the currently selected company.</p>
            {fieldErrors.company_id && <div className="text-xs font-medium text-red-600">{fieldErrors.company_id}</div>}
          </div>

          <div className="space-y-1.5">
            <label className={fieldLabel}>Recurrence</label>
            <select
              className={fieldSelect}
              value={s.frequency}
              onChange={(e) => setField("frequency", e.target.value as ComplianceFrequency)}
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Custom</option>
            </select>
            <p className={fieldHelper}>How often new instances should be generated.</p>
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className={fieldLabel}>Title</label>
            <input
              className={fieldInput}
              value={s.title}
              onChange={(e) => setField("title", e.target.value)}
              placeholder="e.g. Quarterly VAT filing"
            />
            {fieldErrors.title && <div className="text-xs font-medium text-red-600">{fieldErrors.title}</div>}
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className={fieldLabel}>Description</label>
            <textarea
              className={fieldTextarea}
              rows={3}
              value={s.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="Optional context for people completing this obligation."
            />
          </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-6">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Schedule</h4>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
          {(s.frequency === "monthly" || s.frequency === "quarterly" || s.frequency === "yearly") && (
            <div className="space-y-1.5">
              <label className={fieldLabel}>Day of month</label>
              <input
                className={fieldInput}
                type="number"
                min={1}
                max={31}
                value={s.day_of_month}
                onChange={(e) => setField("day_of_month", e.target.value)}
              />
              <p className={fieldHelper}>Used for monthly, quarterly, and yearly patterns.</p>
              {fieldErrors.day_of_month && <div className="text-xs font-medium text-red-600">{fieldErrors.day_of_month}</div>}
            </div>
          )}

          {s.frequency === "yearly" && (
            <div className="space-y-1.5">
              <label className={fieldLabel}>Month of year</label>
              <input
                className={fieldInput}
                type="number"
                min={1}
                max={12}
                value={s.month_of_year}
                onChange={(e) => setField("month_of_year", e.target.value)}
              />
              {fieldErrors.month_of_year && (
                <div className="text-xs font-medium text-red-600">{fieldErrors.month_of_year}</div>
              )}
            </div>
          )}

          {s.frequency === "custom" && (
            <div className="space-y-1.5 md:col-span-2">
              <label className={fieldLabel}>Custom interval (days)</label>
              <input
                className={fieldInput}
                type="number"
                min={1}
                value={s.custom_interval_days}
                onChange={(e) => setField("custom_interval_days", e.target.value)}
              />
              <p className={fieldHelper}>Number of days between each generated instance.</p>
              {fieldErrors.custom_interval_days && (
                <div className="text-xs font-medium text-red-600">{fieldErrors.custom_interval_days}</div>
              )}
            </div>
          )}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-6">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ownership (optional)</h4>
          <div className="mt-3 space-y-1.5">
            <label className={fieldLabel}>Assigned user ID</label>
            <input
              className={`${fieldInput} font-mono text-xs`}
              value={s.assigned_user_id}
              onChange={(e) => setField("assigned_user_id", e.target.value)}
              placeholder="UUID of a workspace user"
            />
            <p className={fieldHelper}>Leave blank if ownership is not assigned yet.</p>
          </div>
        </div>

        {error && <div className="text-sm font-medium text-red-600">{error}</div>}

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <Button disabled={busy || !s.title.trim() || !s.company_id.trim()} onClick={submit}>
            {mode === "create" ? (busy ? "Creating…" : "Create template") : busy ? "Saving…" : "Save changes"}
          </Button>
          {onCancel && (
            <Button variant="outline" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

