import { apiFetch } from "./http";

export type DocumentRequirement = {
  id: string;
  compliance_item_id: string;
  name: string;
  description: string | null;
  is_required: boolean;
  sort_order: number | null;
  created_at: string;
  updated_at: string;
};

export type CreateDocumentRequirementInput = {
  name: string;
  description?: string | null;
  is_required?: boolean;
  sort_order?: number | null;
};

export type UpdateDocumentRequirementInput = Partial<CreateDocumentRequirementInput>;

export const documentRequirementsService = {
  list(itemId: string): Promise<DocumentRequirement[]> {
    return apiFetch<DocumentRequirement[]>(`/compliance-items/${encodeURIComponent(itemId)}/document-requirements`);
  },

  create(itemId: string, input: CreateDocumentRequirementInput): Promise<DocumentRequirement> {
    return apiFetch<DocumentRequirement>(`/compliance-items/${encodeURIComponent(itemId)}/document-requirements`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  update(itemId: string, requirementId: string, input: UpdateDocumentRequirementInput): Promise<DocumentRequirement> {
    return apiFetch<DocumentRequirement>(
      `/compliance-items/${encodeURIComponent(itemId)}/document-requirements/${encodeURIComponent(requirementId)}`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      },
    );
  },

  delete(itemId: string, requirementId: string): Promise<void> {
    return apiFetch<void>(
      `/compliance-items/${encodeURIComponent(itemId)}/document-requirements/${encodeURIComponent(requirementId)}`,
      {
        method: "DELETE",
      },
    );
  },
};

