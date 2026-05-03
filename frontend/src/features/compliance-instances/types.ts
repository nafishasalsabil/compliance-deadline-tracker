export type ComplianceStatus = "pending" | "in_progress" | "submitted" | "verified" | "overdue";

export type ComplianceItemNested = {
  id: string;
  company_id: string;
  title: string;
  frequency: "monthly" | "quarterly" | "yearly" | "custom";
  company?: { id: string; name: string } | null;
};

export type ComplianceInstance = {
  id: string;
  compliance_item_id: string;
  due_date: string;
  status: ComplianceStatus;
  is_overdue: boolean;
  submitted_at: string | null;
  submitted_by_user_id?: string | null;
  submission_method?: string | null;
  submission_reference?: string | null;
  receipt_document_id?: string | null;
  verified_at: string | null;
  verified_by_user_id?: string | null;
  review_notes?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  compliance_item: ComplianceItemNested;
};

/** Document metadata as returned by the API (GET/PATCH/POST). */
export type DocumentRecord = {
  id: string;
  compliance_instance_id: string;
  file_name: string;
  file_url: string;
  uploaded_by_user_id: string | null;
  uploaded_at: string;
  uploaded_by?: { id: string; email: string; full_name?: string | null } | null;
};


