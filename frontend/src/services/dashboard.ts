import { apiFetch } from "./http";

export type DashboardRecentInstance = {
  id: string;
  due_date: string;
  status: "pending" | "in_progress" | "submitted" | "verified" | "overdue";
  is_overdue: boolean;
  compliance_item: {
    id: string;
    title: string;
    company_id: string;
    frequency: "monthly" | "quarterly" | "yearly" | "custom";
    company?: { id: string; name: string } | null;
  };
};

export type DashboardActivityLog = {
  id: string;
  action: string;
  metadata_json: Record<string, unknown> | null;
  created_at: string;
  user_id: string | null;
  compliance_instance_id: string | null;
  compliance_item_id: string | null;
  user?: { id: string; email: string; full_name?: string | null } | null;
};

export type DashboardSummaryResponse = {
  overdue_count: number;
  due_today_count: number;
  due_this_week_count: number;
  upcoming_count: number;
  recent_instances: DashboardRecentInstance[];
  urgent_instances: DashboardRecentInstance[];
  recent_activity: DashboardActivityLog[];
};

export const dashboardService = {
  summary(companyId?: string): Promise<DashboardSummaryResponse> {
    const qs = companyId ? `?company_id=${encodeURIComponent(companyId)}` : "";
    return apiFetch<DashboardSummaryResponse>(`/dashboard/summary${qs}`);
  },

  // Legacy/company-scoped endpoints still exist for now.
  getCompanyDashboard(companyId: string): Promise<any> {
    return apiFetch<any>(`/companies/${companyId}/dashboard`);
  },

  generateInstances(companyId: string): Promise<{ created: number }> {
    return apiFetch<{ created: number }>(`/companies/${companyId}/generate-instances`, { method: "POST" });
  },
};

