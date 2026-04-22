import type { ComplianceFrequency, ComplianceItem } from "@/features/compliance-items/types";
import { apiFetch } from "./http";

export type ListComplianceItemsQuery = {
  company_id: string;
  is_active?: boolean;
};

export type CreateComplianceItemInput = {
  company_id: string;
  title: string;
  description?: string | null;
  frequency: ComplianceFrequency;
  day_of_month?: number | null;
  month_of_year?: number | null;
  custom_interval_days?: number | null;
  assigned_user_id?: string | null;
};

export type UpdateComplianceItemInput = Partial<
  Pick<
    CreateComplianceItemInput,
    | "title"
    | "description"
    | "frequency"
    | "day_of_month"
    | "month_of_year"
    | "custom_interval_days"
    | "assigned_user_id"
  > & {
    is_active: boolean;
  }
>;

export const complianceItemsService = {
  list(query: ListComplianceItemsQuery): Promise<ComplianceItem[]> {
    const params = new URLSearchParams({ company_id: query.company_id });
    if (query.is_active !== undefined) params.set("is_active", String(query.is_active));
    return apiFetch<ComplianceItem[]>(`/compliance-items?${params.toString()}`);
  },

  create(input: CreateComplianceItemInput): Promise<ComplianceItem> {
    return apiFetch<ComplianceItem>("/compliance-items", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  update(itemId: string, input: UpdateComplianceItemInput): Promise<ComplianceItem> {
    return apiFetch<ComplianceItem>(`/compliance-items/${itemId}`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  delete(itemId: string): Promise<void> {
    return apiFetch<void>(`/compliance-items/${itemId}`, { method: "DELETE" });
  },
};

