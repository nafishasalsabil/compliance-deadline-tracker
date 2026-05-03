import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { ComplianceFrequency, ComplianceItem } from "../types";
import { fieldHelper, fieldInput, fieldLabel, fieldSelect, fieldTextarea } from "@/lib/form-classes";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { toApiError } from "@/services/http";
import { documentRequirementsService, type DocumentRequirement } from "@/services/documentRequirements";

type FormState = {
  company_id: string;
  title: string;
  description: string;

  regulation_area: string;
  authority_name: string;
  legal_basis: string;
  submission_channel: string;
  internal_owner_role: string;

  risk_rating: string;
  risk_notes: string;
  penalty_notes: string;
  lead_time_days: string;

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

      regulation_area: item.regulation_area ?? "",
      authority_name: item.authority_name ?? "",
      legal_basis: item.legal_basis ?? "",
      submission_channel: item.submission_channel ?? "",
      internal_owner_role: item.internal_owner_role ?? "",

      risk_rating: item.risk_rating ?? "",
      risk_notes: item.risk_notes ?? "",
      penalty_notes: item.penalty_notes ?? "",
      lead_time_days: item.lead_time_days?.toString() ?? "",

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

    regulation_area: "",
    authority_name: "",
    legal_basis: "",
    submission_channel: "",
    internal_owner_role: "",

    risk_rating: "",
    risk_notes: "",
    penalty_notes: "",
    lead_time_days: "",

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

    regulation_area?: string | null;
    authority_name?: string | null;
    legal_basis?: string | null;
    submission_channel?: string | null;
    internal_owner_role?: string | null;

    risk_rating?: string | null;
    risk_notes?: string | null;
    penalty_notes?: string | null;
    lead_time_days?: number | null;

    frequency: ComplianceFrequency;
    day_of_month?: number | null;
    month_of_year?: number | null;
    custom_interval_days?: number | null;
    assigned_user_id?: string | null;
  }) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const queryClient = useQueryClient();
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

    payload.regulation_area = s.regulation_area.trim() ? s.regulation_area.trim() : null;
    payload.authority_name = s.authority_name.trim() ? s.authority_name.trim() : null;
    payload.legal_basis = s.legal_basis.trim() ? s.legal_basis.trim() : null;
    payload.submission_channel = s.submission_channel.trim() ? s.submission_channel.trim() : null;
    payload.internal_owner_role = s.internal_owner_role.trim() ? s.internal_owner_role.trim() : null;

    payload.risk_rating = s.risk_rating.trim() ? s.risk_rating.trim() : null;
    payload.risk_notes = s.risk_notes.trim() ? s.risk_notes.trim() : null;
    payload.penalty_notes = s.penalty_notes.trim() ? s.penalty_notes.trim() : null;
    {
      const n = Number(s.lead_time_days);
      payload.lead_time_days = s.lead_time_days.trim() ? (Number.isFinite(n) ? n : null) : null;
    }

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

  const requirementsQuery = useQuery({
    queryKey: ["doc-requirements", item?.id],
    queryFn: async () => documentRequirementsService.list(item!.id),
    enabled: mode === "edit" && !!item?.id,
  });

  const createReqMutation = useMutation({
    mutationFn: async (input: { name: string; is_required: boolean }) => {
      if (!item) throw new Error("Missing item");
      return documentRequirementsService.create(item.id, input);
    },
    onSuccess: async () => {
      await requirementsQuery.refetch();
    },
  });

  const updateReqMutation = useMutation({
    mutationFn: async (args: { requirementId: string; patch: Partial<DocumentRequirement> }) => {
      if (!item) throw new Error("Missing item");
      return documentRequirementsService.update(item.id, args.requirementId, args.patch);
    },
    onSuccess: async () => {
      await requirementsQuery.refetch();
    },
  });

  const deleteReqMutation = useMutation({
    mutationFn: async (requirementId: string) => {
      if (!item) throw new Error("Missing item");
      return documentRequirementsService.delete(item.id, requirementId);
    },
    onSuccess: async () => {
      await requirementsQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ["client-docs"], exact: false });
    },
  });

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
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Register (optional)</h4>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className={fieldLabel}>Regulation area</label>
              <select
                className={fieldSelect}
                value={s.regulation_area}
                onChange={(e) => setField("regulation_area", e.target.value)}
              >
                <option value="">Unspecified</option>
                <option value="tax_vat">Tax / VAT</option>
                <option value="company_law">Company law</option>
                <option value="labor_hr">Labor / HR</option>
                <option value="trade_license">Trade / license</option>
                <option value="industry">Industry rules</option>
                <option value="environment">Environmental</option>
                <option value="data_security">Data / security</option>
                <option value="other">Other</option>
              </select>
              <p className={fieldHelper}>Used for register-style filtering and reporting.</p>
            </div>

            <div className="space-y-1.5">
              <label className={fieldLabel}>Authority</label>
              <input
                className={fieldInput}
                value={s.authority_name}
                onChange={(e) => setField("authority_name", e.target.value)}
                placeholder="e.g. NBR, RJSC, City Corporation"
              />
            </div>

            <div className="space-y-1.5">
              <label className={fieldLabel}>Submission channel</label>
              <input
                className={fieldInput}
                value={s.submission_channel}
                onChange={(e) => setField("submission_channel", e.target.value)}
                placeholder="e.g. VAT portal / Physical submission"
              />
            </div>

            <div className="space-y-1.5">
              <label className={fieldLabel}>Internal owner role</label>
              <input
                className={fieldInput}
                value={s.internal_owner_role}
                onChange={(e) => setField("internal_owner_role", e.target.value)}
                placeholder="e.g. Finance / Legal / HR"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className={fieldLabel}>Legal basis / notes</label>
              <textarea
                className={fieldTextarea}
                rows={3}
                value={s.legal_basis}
                onChange={(e) => setField("legal_basis", e.target.value)}
                placeholder="Optional reference: section, rule, portal instruction, etc."
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-6">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Risk (optional)</h4>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className={fieldLabel}>Risk rating</label>
              <select
                className={fieldSelect}
                value={s.risk_rating}
                onChange={(e) => setField("risk_rating", e.target.value)}
              >
                <option value="">Unspecified</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
              <p className={fieldHelper}>A simple severity tag for portfolio reporting.</p>
            </div>

            <div className="space-y-1.5">
              <label className={fieldLabel}>Lead time (days)</label>
              <input
                className={fieldInput}
                type="number"
                min={0}
                value={s.lead_time_days}
                onChange={(e) => setField("lead_time_days", e.target.value)}
                placeholder="e.g. 10"
              />
              <p className={fieldHelper}>How many days before the due date work should start.</p>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className={fieldLabel}>Risk notes</label>
              <textarea
                className={fieldTextarea}
                rows={3}
                value={s.risk_notes}
                onChange={(e) => setField("risk_notes", e.target.value)}
                placeholder="What could go wrong? What triggers this risk?"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className={fieldLabel}>Penalty / impact</label>
              <textarea
                className={fieldTextarea}
                rows={3}
                value={s.penalty_notes}
                onChange={(e) => setField("penalty_notes", e.target.value)}
                placeholder="Penalty, business impact, legal risk, escalation, etc."
              />
            </div>
          </div>
        </div>

        {mode === "edit" && item ? (
          <div className="border-t border-slate-100 pt-6">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Evidence requirements</h4>
            <div className="mt-3 space-y-3">
              <p className={fieldHelper}>
                Define the documents you expect for each filing instance (e.g. challan, acknowledgement, signed minutes).
              </p>

              {requirementsQuery.isError ? (
                <div className="text-sm font-medium text-red-600">{toApiError(requirementsQuery.error).message}</div>
              ) : null}

              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
                  <div className="text-sm font-semibold text-slate-800">Checklist</div>
                  <div className="text-xs text-slate-500">
                    {requirementsQuery.isLoading ? "Loading…" : `${(requirementsQuery.data ?? []).length} items`}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {(requirementsQuery.data ?? []).map((r) => (
                    <div key={r.id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-900">{r.name}</div>
                        {r.description ? <div className="mt-0.5 text-xs text-slate-600">{r.description}</div> : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={Boolean(r.is_required)}
                            onChange={async (e) => {
                              await updateReqMutation.mutateAsync({
                                requirementId: r.id,
                                patch: { is_required: e.target.checked },
                              });
                            }}
                            disabled={updateReqMutation.isPending || deleteReqMutation.isPending}
                          />
                          Required
                        </label>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={deleteReqMutation.isPending}
                          onClick={async () => {
                            const ok = window.confirm(`Delete requirement "${r.name}"?`);
                            if (!ok) return;
                            await deleteReqMutation.mutateAsync(r.id);
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}

                  {!requirementsQuery.isLoading && (requirementsQuery.data ?? []).length === 0 ? (
                    <div className="px-3 py-3 text-sm text-slate-600">No requirements yet.</div>
                  ) : null}
                </div>
              </div>

              <AddRequirementRow
                busy={createReqMutation.isPending}
                error={createReqMutation.isError ? toApiError(createReqMutation.error).message : null}
                onAdd={async (name, required) => {
                  await createReqMutation.mutateAsync({ name, is_required: required });
                }}
              />
            </div>
          </div>
        ) : null}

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

function AddRequirementRow({
  busy,
  error,
  onAdd,
}: {
  busy: boolean;
  error: string | null;
  onAdd: (name: string, required: boolean) => void | Promise<void>;
}) {
  const [name, setName] = useState("");
  const [required, setRequired] = useState(true);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
        <div className="space-y-1.5 sm:col-span-2">
          <label className={fieldLabel}>New requirement</label>
          <input
            className={fieldInput}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Payment challan"
            disabled={busy}
          />
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} disabled={busy} />
            Required
          </label>
          <Button
            size="sm"
            disabled={busy || !name.trim()}
            onClick={async () => {
              const trimmed = name.trim();
              if (!trimmed) return;
              await onAdd(trimmed, required);
              setName("");
              setRequired(true);
            }}
          >
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
      </div>
      {error ? <div className="mt-2 text-sm font-medium text-red-600">{error}</div> : null}
    </div>
  );
}

