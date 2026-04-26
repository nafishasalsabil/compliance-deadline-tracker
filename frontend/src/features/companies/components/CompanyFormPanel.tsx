import { useEffect, useMemo, useState } from "react";

import type { Company } from "../types";
import { fieldInput, fieldLabel } from "@/lib/form-classes";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export function CompanyFormPanel({
  mode,
  company,
  busy,
  error,
  showAdminEmail,
  onSubmit,
  onCancel,
}: {
  mode: "create" | "edit";
  company?: Company | null;
  busy: boolean;
  error: string | null;
  showAdminEmail?: boolean;
  onSubmit: (input: { name: string; admin_email?: string }) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const initialName = useMemo(() => (mode === "edit" ? company?.name ?? "" : ""), [mode, company?.name]);
  const [name, setName] = useState(initialName);
  const [adminEmail, setAdminEmail] = useState("");

  useEffect(() => {
    setName(initialName);
  }, [initialName]);

  const title = mode === "create" ? "Create company" : "Edit company";
  const description =
    mode === "create"
      ? "Companies group compliance templates, instances, and dashboard metrics."
      : "Update the display name for this organization.";

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <label className={fieldLabel} htmlFor="company-name">
            Company name
          </label>
          <input
            id="company-name"
            className={fieldInput}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Northwind Logistics Ltd."
            autoComplete="organization"
          />
        </div>

        {mode === "create" && showAdminEmail ? (
          <div className="space-y-1.5">
            <label className={fieldLabel} htmlFor="company-admin-email">
              Initial company admin email (optional)
            </label>
            <input
              id="company-admin-email"
              className={fieldInput}
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="admin@company.com"
              autoComplete="email"
            />
          </div>
        ) : null}

        {error && <div className="text-sm font-medium text-red-600">{error}</div>}

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <Button
            disabled={busy || !name.trim()}
            onClick={() => {
              const input: { name: string; admin_email?: string } = { name: name.trim() };
              if (mode === "create" && showAdminEmail && adminEmail.trim()) {
                input.admin_email = adminEmail.trim();
              }
              onSubmit(input);
            }}
          >
            {mode === "create" ? (busy ? "Creating…" : "Create company") : busy ? "Saving…" : "Save changes"}
          </Button>
          {onCancel && (
            <Button variant="outline" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
