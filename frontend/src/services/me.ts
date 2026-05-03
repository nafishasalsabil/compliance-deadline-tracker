import { apiFetch } from "./http";

export type Me = {
  id: string;
  email: string | null;
  is_platform_admin: boolean;
};

export type MeFirmRow = {
  firm_id: string | null;
  firm_name: string | null;
  role: "owner" | "manager" | "staff" | null;
  is_platform_admin: boolean;
};

export const meService = {
  get(): Promise<Me> {
    return apiFetch<Me>("/me");
  },

  firm(): Promise<MeFirmRow | MeFirmRow[]> {
    return apiFetch<MeFirmRow | MeFirmRow[]>("/me/firm");
  },
};

