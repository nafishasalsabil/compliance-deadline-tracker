import { apiFetch } from "./http";

export type Me = {
  id: string;
  email: string | null;
  is_platform_admin: boolean;
};

export const meService = {
  get(): Promise<Me> {
    return apiFetch<Me>("/me");
  },
};

