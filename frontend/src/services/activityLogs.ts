import { apiFetch } from "./http";

export const activityLogsService = {
  list(params: {
    company_id?: string;
    limit?: number;
    cursor_before?: string;
    user_id?: string;
    action?: string;
    entity_type?: string;
    entity_id?: string;
    date_from?: string;
    date_to?: string;
    q?: string;
  }): Promise<any[]> {
    const qs = new URLSearchParams();
    if (params.company_id) qs.set("company_id", params.company_id);
    qs.set("limit", String(params.limit ?? 50));
    if (params.cursor_before) qs.set("cursor_before", params.cursor_before);
    if (params.user_id) qs.set("user_id", params.user_id);
    if (params.action) qs.set("action", params.action);
    if (params.entity_type) qs.set("entity_type", params.entity_type);
    if (params.entity_id) qs.set("entity_id", params.entity_id);
    if (params.date_from) qs.set("date_from", params.date_from);
    if (params.date_to) qs.set("date_to", params.date_to);
    if (params.q) qs.set("q", params.q);
    return apiFetch<any[]>(`/activity-logs?${qs.toString()}`);
  },
};

