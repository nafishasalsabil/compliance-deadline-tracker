import { apiFetch } from "@/shared/api";

export type Dashboard = {
  summary: {
    now: string;
    overdue_count: number;
    due_soon_count: number;
    upcoming_count: number;
  };
  overdue: unknown[];
  due_soon: unknown[];
  upcoming: unknown[];
};

export function getDashboard(companyId: string) {
  return apiFetch<Dashboard>(`/companies/${companyId}/dashboard`);
}

export function generateInstances(companyId: string) {
  return apiFetch<{ created: number }>(`/companies/${companyId}/generate-instances`, {
    method: "POST",
  });
}

