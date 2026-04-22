import { useMemo } from "react";

import type { Company } from "./types";

export function CompanySwitcher({
  companies,
  activeCompanyId,
  onChange,
}: {
  companies: Company[];
  activeCompanyId: string;
  onChange: (id: string) => void;
}) {
  const active = useMemo(
    () => companies.find((c) => c.id === activeCompanyId) ?? null,
    [companies, activeCompanyId],
  );

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="company-scope" className="text-xs font-medium uppercase tracking-wide text-neutral-500">
        Company
      </label>
      <select
        id="company-scope"
        className="min-w-[10rem] max-w-[14rem] truncate rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-medium text-neutral-900 shadow-sm outline-none focus:border-neutral-300 focus:ring-2 focus:ring-neutral-900/5"
        value={active?.id ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        {companies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
