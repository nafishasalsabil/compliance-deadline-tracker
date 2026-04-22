export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:8000";

export function buildApiUrl(path: string): string {
  const base = API_BASE_URL.replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  // Backend mounts all routers under `/api`
  return p === "/api" || p.startsWith("/api/") ? `${base}${p}` : `${base}/api${p}`;
}

