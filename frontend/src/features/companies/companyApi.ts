import { apiFetch } from "@/shared/api";
import type { Company } from "./types";

export function listCompanies() {
  return apiFetch<Company[]>("/companies");
}

export function createCompany(input: { name: string }) {
  return apiFetch<Company>("/companies", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteCompany(companyId: string) {
  return apiFetch<void>(`/companies/${companyId}`, {
    method: "DELETE",
  });
}

