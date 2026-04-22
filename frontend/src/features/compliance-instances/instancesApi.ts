import { apiFetch } from "@/shared/api";
import type { ComplianceInstance, ComplianceStatus, DocumentRecord } from "./types";

function buildInstancesQuery(params: {
  company_id?: string;
  status?: ComplianceStatus;
  assigned_user_id?: string;
  due_before?: string;
  due_after?: string;
}) {
  const sp = new URLSearchParams();
  if (params.company_id) sp.set("company_id", params.company_id);
  if (params.status) sp.set("status", params.status);
  if (params.assigned_user_id) sp.set("assigned_user_id", params.assigned_user_id);
  if (params.due_before) sp.set("due_before", params.due_before);
  if (params.due_after) sp.set("due_after", params.due_after);
  return sp.toString();
}

export function listInstances(
  companyId: string | undefined,
  status?: ComplianceStatus,
  extra?: { assigned_user_id?: string; due_before?: string; due_after?: string },
) {
  const qs = buildInstancesQuery({ company_id: companyId, status, ...extra });
  return apiFetch<ComplianceInstance[]>(`/compliance-instances${qs ? `?${qs}` : ""}`);
}

export function getInstance(instanceId: string) {
  return apiFetch<ComplianceInstance>(`/compliance-instances/${instanceId}`);
}

export function patchInstanceStatus(
  instanceId: string,
  input: { status?: ComplianceStatus; notes?: string | null },
) {
  return apiFetch<ComplianceInstance>(`/compliance-instances/${instanceId}/status`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function listDocuments(instanceId: string) {
  return apiFetch<DocumentRecord[]>(`/compliance-instances/${instanceId}/documents`);
}

export function createDocumentMeta(
  instanceId: string,
  input: {
    file_name: string;
    file_url: string;
    uploaded_by_user_id?: string | null;
  },
) {
  return apiFetch<DocumentRecord>(`/documents`, {
    method: "POST",
    body: JSON.stringify({
      compliance_instance_id: instanceId,
      file_name: input.file_name,
      file_url: input.file_url,
      ...(input.uploaded_by_user_id != null && input.uploaded_by_user_id !== ""
        ? { uploaded_by_user_id: input.uploaded_by_user_id }
        : {}),
    }),
  });
}
