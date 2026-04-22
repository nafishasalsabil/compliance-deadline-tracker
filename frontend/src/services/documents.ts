import type { DocumentRecord } from "@/features/compliance-instances/types";
import { apiFetch } from "./http";

export type CreateDocumentMetadataInput = {
  compliance_instance_id: string;
  file_name: string;
  file_url: string;
};

export const documentsService = {
  listByInstance(instanceId: string): Promise<DocumentRecord[]> {
    return apiFetch<DocumentRecord[]>(`/compliance-instances/${instanceId}/documents`);
  },

  createMetadata(input: CreateDocumentMetadataInput): Promise<DocumentRecord> {
    return apiFetch<DocumentRecord>("/documents", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};
