import type { ComplianceInstance, ComplianceStatus } from "@/features/compliance-instances/types";
import { apiFetch } from "./http";

export type ListComplianceInstancesQuery = {
  company_id?: string;
  status?: ComplianceStatus;
  assigned_user_id?: string;
  due_before?: string; // ISO timestamp
  due_after?: string; // ISO timestamp
};

export type PatchComplianceInstanceStatusInput = {
  status?: ComplianceStatus;
  assigned_user_id?: string | null;
  notes?: string | null;
  submission_method?: string | null;
  submission_reference?: string | null;
  receipt_document_id?: string | null;
  review_notes?: string | null;
};

export const complianceInstancesService = {
  list(query: ListComplianceInstancesQuery): Promise<ComplianceInstance[]> {
    const sp = new URLSearchParams();
    if (query.company_id) sp.set("company_id", query.company_id);
    if (query.status) sp.set("status", query.status);
    if (query.assigned_user_id) sp.set("assigned_user_id", query.assigned_user_id);
    if (query.due_before) sp.set("due_before", query.due_before);
    if (query.due_after) sp.set("due_after", query.due_after);
    const qs = sp.toString();
    return apiFetch<ComplianceInstance[]>(`/compliance-instances${qs ? `?${qs}` : ""}`);
  },

  get(instanceId: string): Promise<ComplianceInstance> {
    return apiFetch<ComplianceInstance>(`/compliance-instances/${instanceId}`);
  },

  patchStatus(instanceId: string, input: PatchComplianceInstanceStatusInput): Promise<ComplianceInstance> {
    return apiFetch<ComplianceInstance>(`/compliance-instances/${instanceId}/status`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },
};

