const KEY = "cdt.activeCompanyId";

export function getActiveCompanyId(): string | null {
  return localStorage.getItem(KEY);
}

export function setActiveCompanyId(id: string) {
  localStorage.setItem(KEY, id);
}

export function clearActiveCompanyId() {
  localStorage.removeItem(KEY);
}

