export type ComplianceFrequency = "monthly" | "quarterly" | "yearly" | "custom";

export type ComplianceItem = {
  id: string;
  company_id: string;
  title: string;
  description: string | null;

  regulation_area: string | null;
  authority_name: string | null;
  legal_basis: string | null;
  submission_channel: string | null;
  internal_owner_role: string | null;

  risk_rating: string | null;
  risk_notes: string | null;
  penalty_notes: string | null;
  lead_time_days: number | null;

  frequency: ComplianceFrequency;
  day_of_month: number | null;
  month_of_year: number | null;
  custom_interval_days: number | null;
  assigned_user_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

