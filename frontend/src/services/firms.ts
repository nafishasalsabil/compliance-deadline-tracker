import { apiFetch } from "./http";

export type FirmPortfolioStatus = "pending" | "in_progress" | "submitted" | "verified" | "overdue";

export type FirmPortfolioItem = {
  instance_id: string;
  status: FirmPortfolioStatus;
  due_date: string; // ISO
  title: string;
  company_id: string;
  company_name: string;
  assigned_user_id: string | null;
  assigned_user_full_name: string | null;
  submission_reference?: string | null;
  receipt_document_id?: string | null;
};

export type GetFirmPortfolioParams = {
  status?: FirmPortfolioStatus;
  assigned_user_id?: string;
  due_before?: string; // YYYY-MM-DD
  due_after?: string; // YYYY-MM-DD
};

export async function getFirmPortfolio(firmId: string, params: GetFirmPortfolioParams = {}): Promise<FirmPortfolioItem[]> {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", params.status);
  if (params.assigned_user_id) sp.set("assigned_user_id", params.assigned_user_id);
  if (params.due_before) sp.set("due_before", params.due_before);
  if (params.due_after) sp.set("due_after", params.due_after);
  const qs = sp.toString();
  return apiFetch<FirmPortfolioItem[]>(`/firms/${encodeURIComponent(firmId)}/portfolio${qs ? `?${qs}` : ""}`);
}

export type FirmTemplate = {
  id: string;
  firm_id: string;
  title: string;
  description: string | null;
  frequency: string;
  template_key: string | null;
  created_at: string;
};

export async function getFirmTemplates(firmId: string): Promise<FirmTemplate[]> {
  return apiFetch<FirmTemplate[]>(`/firms/${encodeURIComponent(firmId)}/templates`);
}

export type CreateFirmTemplateBody = {
  title: string;
  description?: string | null;
  frequency: "monthly" | "quarterly" | "yearly";
  template_key?: string | null;
};

export async function createFirmTemplate(firmId: string, body: CreateFirmTemplateBody): Promise<FirmTemplate> {
  return apiFetch<FirmTemplate>(`/firms/${encodeURIComponent(firmId)}/templates`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type FirmStaffMember = {
  user_id: string;
  full_name: string | null;
  email: string;
  role: string;
};

export async function getFirmStaff(firmId: string): Promise<FirmStaffMember[]> {
  return apiFetch<FirmStaffMember[]>(`/firms/${encodeURIComponent(firmId)}/staff`);
}

export type ApplyFirmTemplateBody = {
  company_id: string;
  assigned_user_id?: string | null;
};

export type AppliedComplianceItem = {
  id: string;
  company_id: string;
  title: string;
  description: string | null;
  frequency: string;
  day_of_month: number | null;
  month_of_year: number | null;
  custom_interval_days: number | null;
  assigned_user_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  instances: { id: string; due_date: string; status: FirmPortfolioStatus }[];
};

export async function applyFirmTemplate(
  firmId: string,
  templateId: string,
  body: ApplyFirmTemplateBody,
): Promise<AppliedComplianceItem> {
  return apiFetch<AppliedComplianceItem>(`/firms/${encodeURIComponent(firmId)}/templates/${encodeURIComponent(templateId)}/apply`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type GetClientInstancesParams = {
  status?: FirmPortfolioStatus;
  assigned_user_id?: string;
  due_before?: string; // ISO timestamp
  due_after?: string; // ISO timestamp
};

export type ClientInstance = {
  id: string;
  compliance_item_id: string;
  assigned_user_id?: string | null;
  assigned_user_full_name?: string | null;
  due_date: string;
  status: FirmPortfolioStatus;
  is_overdue: boolean;
  submitted_at: string | null;
  verified_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  compliance_item: {
    id: string;
    company_id: string;
    title: string;
    frequency: "monthly" | "quarterly" | "yearly" | "custom";
    company?: { id: string; name: string } | null;
  };
};

export async function getClientInstances(companyId: string, params: GetClientInstancesParams = {}): Promise<ClientInstance[]> {
  const sp = new URLSearchParams();
  sp.set("company_id", companyId);
  if (params.status) sp.set("status", params.status);
  if (params.assigned_user_id) sp.set("assigned_user_id", params.assigned_user_id);
  if (params.due_before) sp.set("due_before", params.due_before);
  if (params.due_after) sp.set("due_after", params.due_after);
  const qs = sp.toString();
  return apiFetch<ClientInstance[]>(`/compliance-instances?${qs}`);
}

export type ClientDocument = {
  id: string;
  compliance_instance_id: string;
  file_name: string;
  file_url: string;
  uploaded_by_user_id: string | null;
  uploaded_at: string;
  uploaded_by?: { id: string; email: string; full_name?: string | null } | null;
};

export async function getClientDocuments(companyId: string): Promise<ClientDocument[]> {
  // Reuse existing instance + instance-documents endpoints; flatten per-instance docs.
  const instances = await getClientInstances(companyId);
  const docs = await Promise.all(
    instances.map((inst) => apiFetch<ClientDocument[]>(`/compliance-instances/${encodeURIComponent(inst.id)}/documents`)),
  );
  return docs.flat();
}

export type FirmClientCompany = {
  id: string;
  name: string;
  created_at: string;
};

export async function getFirmCompanies(_firmId: string): Promise<FirmClientCompany[]> {
  // Equivalent source: /companies already returns companies accessible to this firm user.
  return apiFetch<FirmClientCompany[]>("/companies");
}

export type AdminFirmOwner = {
  id: string;
  email: string;
  full_name: string | null;
};

export type AdminFirmListItem = {
  id: string;
  name: string;
  created_at: string;
  owner: AdminFirmOwner | null;
  total_client_company_count: number;
  total_staff_count: number;
};

export async function adminGetFirms(): Promise<AdminFirmListItem[]> {
  return apiFetch<AdminFirmListItem[]>("/admin/firms");
}

export type AdminCreateFirmResponse = {
  id: string;
  name: string;
  owner: AdminFirmOwner;
};

export async function adminCreateFirm(name: string, ownerEmail: string): Promise<AdminCreateFirmResponse> {
  return apiFetch<AdminCreateFirmResponse>("/admin/firms", {
    method: "POST",
    body: JSON.stringify({ name, owner_email: ownerEmail }),
  });
}

