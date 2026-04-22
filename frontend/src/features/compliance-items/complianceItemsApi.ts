import { apiFetch } from "@/shared/api";
import type { ComplianceFrequency, ComplianceItem } from "./types";

export function listComplianceItems(companyId: string, options?: { is_active?: boolean }) {
  const params = new URLSearchParams({ company_id: companyId });
  if (options?.is_active !== undefined) {
    params.set("is_active", String(options.is_active));
  }
  return apiFetch<ComplianceItem[]>(`/compliance-items?${params.toString()}`);
}

export function createComplianceItem(
  companyId: string,
  input: {
    title: string;
    description?: string | null;
    frequency: ComplianceFrequency;
    day_of_month?: number | null;
    month_of_year?: number | null;
    custom_interval_days?: number | null;
    assigned_user_id?: string | null;
  },
) {
  return apiFetch<ComplianceItem>(`/compliance-items`, {
    method: "POST",
    body: JSON.stringify({ ...input, company_id: companyId }),
  });
}
