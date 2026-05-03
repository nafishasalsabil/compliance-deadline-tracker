import { supabase } from "@/features/auth/supabaseClient";
import { buildApiUrl } from "./config";

export type ApiError = {
  status: number;
  message: string;
};

export function toApiError(e: unknown): ApiError {
  if (typeof e === "object" && e && "status" in e && "message" in e) {
    const status = (e as any).status;
    const message = (e as any).message;
    if (typeof status === "number" && typeof message === "string") {
      // Many FastAPI errors come back as JSON like {"detail":"..."} but our fetch
      // helper currently stores the raw response text. Try to unwrap it so UI
      // shows a human-friendly message.
      const trimmed = message.trim();
      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        try {
          const parsed = JSON.parse(trimmed) as any;
          const detail =
            typeof parsed?.detail === "string"
              ? parsed.detail
              : Array.isArray(parsed?.detail)
                ? parsed.detail.map((d: any) => d?.msg ?? String(d)).join(", ")
                : null;
          if (detail) return { status, message: detail };
        } catch {
          // ignore JSON parsing errors
        }
      }
      return { status, message };
    }
  }
  return { status: 0, message: e instanceof Error ? e.message : "Unknown error" };
}

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getAccessToken();

  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(buildApiUrl(path), {
    ...init,
    headers,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw { status: res.status, message: text || res.statusText } satisfies ApiError;
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text().catch(() => "");
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

