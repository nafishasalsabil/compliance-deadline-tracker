export type Company = {
  id: string;
  name: string;
  created_by_user_id: string;
  created_at: string;
  current_user_role: "platform_admin" | "admin" | "member";
};

export type CompanyMember = {
  id: string;
  email: string;
  role: string;
  status: "active" | "invited";
  created_at: string;
  can_remove: boolean;
};

