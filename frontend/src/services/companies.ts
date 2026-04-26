import type { Company, CompanyMember } from "@/features/companies/types";
import { apiFetch } from "./http";

export type CreateCompanyInput = {
  name: string;
  admin_email?: string;
};

export type UpdateCompanyInput = {
  name: string;
};

export type InviteCompanyMemberInput = {
  email: string;
  role?: string;
  send_invite_email?: boolean;
};

export const companiesService = {
  list(): Promise<Company[]> {
    return apiFetch<Company[]>("/companies");
  },

  create(input: CreateCompanyInput): Promise<Company> {
    return apiFetch<Company>("/companies", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  update(companyId: string, input: UpdateCompanyInput): Promise<Company> {
    return apiFetch<Company>(`/companies/${companyId}`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  delete(companyId: string): Promise<void> {
    return apiFetch<void>(`/companies/${companyId}`, { method: "DELETE" });
  },

  listMembers(companyId: string): Promise<CompanyMember[]> {
    return apiFetch<CompanyMember[]>(`/companies/${companyId}/members`);
  },

  inviteMember(companyId: string, input: InviteCompanyMemberInput): Promise<void> {
    return apiFetch<void>(`/companies/${companyId}/members`, {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        role: input.role ?? "member",
        send_invite_email: input.send_invite_email ?? false,
      }),
    });
  },

  removeMember(companyId: string, memberId: string): Promise<void> {
    return apiFetch<void>(`/companies/${companyId}/members/${memberId}`, { method: "DELETE" });
  },
};

