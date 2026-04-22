export type ComplianceFrequency = "monthly" | "quarterly" | "yearly" | "custom";

export type ComplianceItem = {
  id: string;
  company_id: string;
  title: string;
  description: string | null;
  frequency: ComplianceFrequency;
  day_of_month: number | null;
  month_of_year: number | null;
  custom_interval_days: number | null;
  assigned_user_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

