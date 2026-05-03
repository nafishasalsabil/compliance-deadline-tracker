import type { DocumentRecord } from "@/features/compliance-instances/types";
import { apiFetch } from "./http";

export type ChecklistStatus = "missing" | "provided" | "waived";

export type ChecklistRequirement = {
  id: string;
  compliance_item_id: string;
  name: string;
  description: string | null;
  is_required: boolean;
  sort_order: number | null;
  created_at: string;
  updated_at: string;
};

export type ChecklistRow = {
  requirement: ChecklistRequirement;
  status: ChecklistStatus;
  notes: string | null;
  provided_document: DocumentRecord | null;
  updated_by_user_id: string | null;
  updated_at: string | null;
};

export type PatchChecklistInput = {
  status?: ChecklistStatus | null;
  provided_document_id?: string | null;
  notes?: string | null;
};

export const instanceChecklistService = {
  list(instanceId: string): Promise<ChecklistRow[]> {
    return apiFetch<ChecklistRow[]>(`/compliance-instances/${encodeURIComponent(instanceId)}/checklist`);
  },

  patch(instanceId: string, requirementId: string, input: PatchChecklistInput): Promise<void> {
    return apiFetch<void>(
      `/compliance-instances/${encodeURIComponent(instanceId)}/checklist/${encodeURIComponent(requirementId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    );
  },
};

