import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageBanner } from "@/shared/ui/page-banner";
import { TableWrap, TBody, TD, TH, THead, TR } from "@/shared/ui/table";
import { toApiError } from "@/services/http";
import { adminCreateFirm, adminGetFirms, type AdminFirmListItem } from "@/services/firms";

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function AdminFirmsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [firmName, setFirmName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const firmsQuery = useQuery({
    queryKey: ["admin-firms"],
    queryFn: () => adminGetFirms(),
  });

  const rows: AdminFirmListItem[] = firmsQuery.data ?? [];

  const createMutation = useMutation({
    mutationFn: async (args: { name: string; ownerEmail: string }) => adminCreateFirm(args.name, args.ownerEmail),
    onSuccess: async () => {
      await firmsQuery.refetch();
      setModalError(null);
      setModalOpen(false);
      setFirmName("");
      setOwnerEmail("");
      setNotice("Firm created.");
    },
    onError: (e) => {
      setNotice(null);
      setModalError(toApiError(e).message);
    },
  });

  const sorted = useMemo(() => {
    return [...rows].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  }, [rows]);

  return (
    <PageShell>
      <PageHeader
        title="Firms"
        description="All CA firms on the platform"
        actions={
          <Button
            onClick={() => {
              setModalError(null);
              setModalOpen(true);
            }}
          >
            + Create firm
          </Button>
        }
      />

      {notice && <PageBanner variant="success">{notice}</PageBanner>}
      {firmsQuery.isError ? <PageBanner variant="error">{toApiError(firmsQuery.error).message}</PageBanner> : null}

      {firmsQuery.isLoading ? (
        <Card>
          <CardContent className="py-8 text-sm text-neutral-600">Loading firms…</CardContent>
        </Card>
      ) : (
        <TableWrap>
          <THead>
            <TR>
              <TH>Firm</TH>
              <TH>Owner</TH>
              <TH align="right">Clients</TH>
              <TH align="right">Staff</TH>
              <TH>Created</TH>
              <TH align="right">Actions</TH>
            </TR>
          </THead>
          <TBody>
            {sorted.length === 0 ? (
              <TR>
                <td colSpan={6} className="px-4 py-8 text-sm text-neutral-600">
                  No firms yet.
                </td>
              </TR>
            ) : (
              sorted.map((f) => (
                <TR key={f.id}>
                  <TD className="font-semibold text-neutral-900">{f.name}</TD>
                  <TD>
                    {f.owner ? (
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-neutral-900">{f.owner.full_name ?? "—"}</div>
                        <div className="truncate text-xs text-neutral-600">{f.owner.email}</div>
                      </div>
                    ) : (
                      <div className="text-sm text-neutral-600">—</div>
                    )}
                  </TD>
                  <TD align="right" className="tabular-nums">
                    {f.total_client_company_count}
                  </TD>
                  <TD align="right" className="tabular-nums">
                    {f.total_staff_count}
                  </TD>
                  <TD className="text-sm text-neutral-700">{fmtDate(f.created_at)}</TD>
                  <TD align="right">
                    <Button variant="outline" size="sm" onClick={() => window.alert("Coming soon")}>
                      View
                    </Button>
                  </TD>
                </TR>
              ))
            )}
          </TBody>
        </TableWrap>
      )}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg">
            <Card className="shadow-xl">
              <CardHeader className="space-y-1">
                <CardTitle className="text-lg">Create firm</CardTitle>
                <div className="text-sm text-neutral-600">
                  The owner must have already signed up before you create their firm.
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {modalError ? <PageBanner variant="error">{modalError}</PageBanner> : null}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-neutral-800">Firm name</label>
                  <input
                    className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-neutral-900/10"
                    value={firmName}
                    onChange={(e) => setFirmName(e.target.value)}
                    placeholder="e.g. Rahman & Co."
                    autoFocus
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-neutral-800">Owner email</label>
                  <input
                    className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-neutral-900/10"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@example.com"
                    type="email"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setModalOpen(false);
                      setModalError(null);
                    }}
                    disabled={createMutation.isPending}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={async () => {
                      setModalError(null);
                      await createMutation.mutateAsync({ name: firmName, ownerEmail });
                    }}
                    disabled={createMutation.isPending || !firmName.trim() || !ownerEmail.trim()}
                  >
                    {createMutation.isPending ? "Creating…" : "Create firm"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </PageShell>
  );
}

