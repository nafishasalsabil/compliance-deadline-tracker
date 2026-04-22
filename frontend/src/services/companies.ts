import type { Company } from "@/features/companies/types";
import { apiFetch } from "./http";

export type CreateCompanyInput = {
  name: string;
};

export type UpdateCompanyInput = {
  name: string;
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
};

