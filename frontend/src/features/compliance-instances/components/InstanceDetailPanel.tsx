import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { supabase } from "@/features/auth/supabaseClient";
import type { ComplianceInstance, ComplianceStatus } from "../types";
import { complianceInstancesService } from "@/services/complianceInstances";
import { documentsService } from "@/services/documents";
import { toApiError } from "@/services/http";
import { fieldHelper, fieldInput, fieldLabel, fieldSelect, fieldTextarea } from "@/lib/form-classes";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageBanner } from "@/shared/ui/page-banner";
import { StatusBadge } from "./StatusBadge";

const storageBucket =
  (import.meta.env.VITE_STORAGE_BUCKET as string | undefined)?.trim() || "documents";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const ALLOWED_MIME = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);

function validateUpload(file: File): string | null {
  if (file.size <= 0) return "Empty file.";
  if (file.size > MAX_UPLOAD_BYTES) return "File too large. Max 10MB.";
  if (file.type && !ALLOWED_MIME.has(file.type)) {
    return "Unsupported file type. Allowed: PDF, PNG, JPG/JPEG, WEBP.";
  }
  return null;
}

function formatDue(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.valueOf()) ? iso : d.toLocaleString();
}

export function InstanceDetailPanel({
  instanceId,
  preview,
  onClose,
}: {
  instanceId: string;
  preview?: ComplianceInstance | null;
  onClose?: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState<ComplianceStatus | "">("");
  const [notesDraft, setNotesDraft] = useState("");
  const [submissionMethodDraft, setSubmissionMethodDraft] = useState("");
  const [submissionReferenceDraft, setSubmissionReferenceDraft] = useState("");
  const [receiptDocumentIdDraft, setReceiptDocumentIdDraft] = useState<string>("");
  const [reviewNotesDraft, setReviewNotesDraft] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(t);
  }, [notice]);

  const instanceQuery = useQuery({
    queryKey: ["instance", instanceId],
    queryFn: () => complianceInstancesService.get(instanceId),
  });

  const instance = instanceQuery.data ?? preview ?? null;

  useEffect(() => {
    if (!instance) return;
    setNotesDraft(instance.notes ?? "");
    setSubmissionMethodDraft(instance.submission_method ?? "");
    setSubmissionReferenceDraft(instance.submission_reference ?? "");
    setReceiptDocumentIdDraft(instance.receipt_document_id ?? "");
    setReviewNotesDraft(instance.review_notes ?? "");
  }, [instance]);

  const patchMutation = useMutation({
    mutationFn: () => {
      const payload: {
        status?: ComplianceStatus;
        notes?: string | null;
        submission_method?: string | null;
        submission_reference?: string | null;
        receipt_document_id?: string | null;
        review_notes?: string | null;
      } = {};
      if (statusDraft) payload.status = statusDraft;
      payload.notes = notesDraft;
      if (submissionMethodDraft.trim() || statusDraft === "submitted") {
        payload.submission_method = submissionMethodDraft.trim() ? submissionMethodDraft.trim() : null;
      }
      if (submissionReferenceDraft.trim() || statusDraft === "submitted") {
        payload.submission_reference = submissionReferenceDraft.trim() ? submissionReferenceDraft.trim() : null;
      }
      if (receiptDocumentIdDraft || statusDraft === "submitted") {
        payload.receipt_document_id = receiptDocumentIdDraft ? receiptDocumentIdDraft : null;
      }
      if (reviewNotesDraft.trim() || statusDraft === "verified") {
        payload.review_notes = reviewNotesDraft.trim() ? reviewNotesDraft.trim() : null;
      }
      return complianceInstancesService.patchStatus(instanceId, payload);
    },
    onSuccess: async () => {
      setStatusError(null);
      setStatusDraft("");
      setNotice("Instance updated.");
      await instanceQuery.refetch();
    },
    onError: (e) => {
      setStatusError(toApiError(e).message);
    },
  });

  const docsQuery = useQuery({
    queryKey: ["instance-docs", instanceId],
    queryFn: () => documentsService.listByInstance(instanceId),
    enabled: !!instanceId,
  });

  const createDocMutation = useMutation({
    mutationFn: () =>
      documentsService.createMetadata({
        compliance_instance_id: instanceId,
        file_name: fileName.trim(),
        file_url: fileUrl.trim(),
      }),
    onSuccess: async () => {
      setFormError(null);
      setFileName("");
      setFileUrl("");
      setNotice("Document metadata saved.");
      await docsQuery.refetch();
    },
    onError: (e) => {
      setFormError(toApiError(e).message);
    },
  });

  const title = useMemo(() => {
    if (!instance) return "Compliance instance";
    return instance.compliance_item?.title ?? "Compliance instance";
  }, [instance]);

  async function onPickFile(file: File) {
    setUploadError(null);
    const err = validateUpload(file);
    if (err) {
      setUploadError(err);
      return;
    }
    setUploadBusy(true);
    try {
      const safeName = file.name.replaceAll("/", "_");
      const path = `${instanceId}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from(storageBucket).upload(path, file, {
        cacheControl: "3600",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      const { data: publicUrlData } = supabase.storage.from(storageBucket).getPublicUrl(path);
      const publicUrl = publicUrlData.publicUrl;
      setFormError(null);
      setFileName(file.name);
      setFileUrl(publicUrl);
      setNotice("Upload complete — review fields, then save metadata.");
    } catch (e) {
      setUploadError(toApiError(e).message);
    } finally {
      setUploadBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/40 px-5 py-4">
        <div className="min-w-0 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Instance</div>
          <h2 className="truncate text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
          {instance && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 text-sm text-slate-600">
              <span className="whitespace-nowrap">{formatDue(instance.due_date)}</span>
              <StatusBadge status={instance.status} showLateHint={instance.is_overdue && instance.status !== "overdue"} />
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onClose && (
            <Button type="button" variant="outline" size="sm" asChild>
              <Link to={`/instances/${instanceId}`}>Full page</Link>
            </Button>
          )}
          {onClose && (
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {notice && <PageBanner variant="success">{notice}</PageBanner>}

        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
            <CardDescription>Core fields for this deadline occurrence.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {instanceQuery.isLoading && <div className="text-slate-600">Loading instance…</div>}
            {instanceQuery.isError && (
              <PageBanner variant="error">{toApiError(instanceQuery.error).message}</PageBanner>
            )}
            {instance && (
              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <dt className={fieldLabel}>Company</dt>
                  <dd className="text-slate-900">{instance.compliance_item?.company?.name ?? instance.compliance_item?.company_id}</dd>
                </div>
                <div className="space-y-1">
                  <dt className={fieldLabel}>Item id</dt>
                  <dd className="font-mono text-xs text-slate-700">{instance.compliance_item_id}</dd>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <dt className={fieldLabel}>Instance id</dt>
                  <dd className="break-all font-mono text-xs text-slate-700">{instance.id}</dd>
                </div>
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Workflow</CardTitle>
            <CardDescription>Update status and notes. Transitions must follow server rules.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!instance && !instanceQuery.isLoading && (
              <p className="text-sm text-slate-600">Load the instance to edit status.</p>
            )}
            {instance && (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className={fieldLabel} htmlFor="instance-status">
                      Set status
                    </label>
                    <select
                      id="instance-status"
                      className={fieldSelect}
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as ComplianceStatus | "")}
                      disabled={patchMutation.isPending}
                    >
                      <option value="">(no change)</option>
                      <option value="pending">Pending</option>
                      <option value="in_progress">In progress</option>
                      <option value="submitted">Submitted</option>
                      <option value="verified">Verified</option>
                      <option value="overdue">Overdue</option>
                    </select>
                    <p className={fieldHelper}>Choose a new state, or leave unchanged and edit notes only.</p>
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <label className={fieldLabel} htmlFor="instance-notes">
                      Notes
                    </label>
                    <textarea
                      id="instance-notes"
                      className={fieldTextarea}
                      rows={3}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      disabled={patchMutation.isPending}
                      placeholder="Context for reviewers or your future self."
                    />
                  </div>
                </div>

                <div className="grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className={fieldLabel}>Submission method</label>
                    <input
                      className={fieldInput}
                      value={submissionMethodDraft}
                      onChange={(e) => setSubmissionMethodDraft(e.target.value)}
                      disabled={patchMutation.isPending}
                      placeholder="e.g. VAT portal / Physical submission"
                    />
                    <p className={fieldHelper}>Optional, but recommended for audit readiness.</p>
                  </div>
                  <div className="space-y-1.5">
                    <label className={fieldLabel}>Submission reference</label>
                    <input
                      className={`${fieldInput} font-mono text-xs`}
                      value={submissionReferenceDraft}
                      onChange={(e) => setSubmissionReferenceDraft(e.target.value)}
                      disabled={patchMutation.isPending}
                      placeholder="e.g. tracking number / acknowledgement id"
                    />
                    <p className={fieldHelper}>Required for submit if no receipt document is linked.</p>
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <label className={fieldLabel}>Receipt document</label>
                    <select
                      className={fieldSelect}
                      value={receiptDocumentIdDraft || ""}
                      onChange={(e) => setReceiptDocumentIdDraft(e.target.value)}
                      disabled={patchMutation.isPending || docsQuery.isLoading}
                    >
                      <option value="">(none)</option>
                      {(docsQuery.data ?? []).map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.file_name}
                        </option>
                      ))}
                    </select>
                    <p className={fieldHelper}>Link an uploaded receipt/acknowledgement for this instance.</p>
                  </div>
                </div>

                <div className="grid gap-4 border-t border-slate-100 pt-4">
                  <div className="space-y-1.5">
                    <label className={fieldLabel}>Review notes</label>
                    <textarea
                      className={fieldTextarea}
                      rows={3}
                      value={reviewNotesDraft}
                      onChange={(e) => setReviewNotesDraft(e.target.value)}
                      disabled={patchMutation.isPending}
                      placeholder="Optional: approval notes or rejection context."
                    />
                    <p className={fieldHelper}>
                      Only reviewers can mark an instance as verified; notes help document the decision.
                    </p>
                  </div>
                </div>

                {statusError && <PageBanner variant="error">{statusError}</PageBanner>}
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  <Button
                    type="button"
                    disabled={
                      patchMutation.isPending ||
                      (!statusDraft &&
                        notesDraft === (instance.notes ?? "") &&
                        submissionMethodDraft === (instance.submission_method ?? "") &&
                        submissionReferenceDraft === (instance.submission_reference ?? "") &&
                        receiptDocumentIdDraft === (instance.receipt_document_id ?? "") &&
                        reviewNotesDraft === (instance.review_notes ?? ""))
                    }
                    onClick={() => patchMutation.mutate()}
                  >
                    {patchMutation.isPending ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Documents</CardTitle>
            <CardDescription>
              Metadata is stored per instance. Paste a URL, or upload to Supabase Storage (if configured) then save.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {docsQuery.isLoading && <div className="text-sm text-slate-600">Loading documents…</div>}
            {docsQuery.isError && (
              <PageBanner variant="error">{toApiError(docsQuery.error).message}</PageBanner>
            )}
            {!docsQuery.isLoading && !docsQuery.isError && docsQuery.data?.length === 0 && (
              <EmptyState
                title="No documents yet"
                description="Attach evidence or filing receipts so the team has a single source of truth."
              />
            )}
            {!docsQuery.isLoading && !docsQuery.isError && (docsQuery.data?.length ?? 0) > 0 && (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {docsQuery.data!.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900">{d.file_name}</div>
                      <div className="truncate font-mono text-xs text-slate-600">{d.file_url}</div>
                      <div className="text-xs text-slate-500">
                        {d.uploaded_by?.email ?? d.uploaded_by_user_id ?? "Unknown uploader"} ·{" "}
                        {new Date(d.uploaded_at).toLocaleString()}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 self-start sm:self-center"
                      onClick={() => window.open(d.file_url, "_blank", "noopener,noreferrer")}
                    >
                      Open
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Add document</h4>
                <p className="mt-1 text-xs text-slate-600">
                  Upload fills file name and public URL when storage is configured; you can also paste a link manually.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,image/*"
                  disabled={uploadBusy || createDocMutation.isPending}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void onPickFile(f);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadBusy || createDocMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadBusy ? "Uploading…" : "Upload file"}
                </Button>
              </div>
              {uploadError && <PageBanner variant="error">{uploadError}</PageBanner>}

              <div className="grid gap-4">
                <div className="space-y-1.5">
                  <label className={fieldLabel} htmlFor="doc-file-name">
                    File name
                  </label>
                  <input
                    id="doc-file-name"
                    className={fieldInput}
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    placeholder="e.g. Q1-evidence.pdf"
                    disabled={createDocMutation.isPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={fieldLabel} htmlFor="doc-file-url">
                    File URL
                  </label>
                  <input
                    id="doc-file-url"
                    className={`${fieldInput} font-mono text-xs`}
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="https://…"
                    disabled={createDocMutation.isPending}
                  />
                  <p className={fieldHelper}>Public HTTPS URL where reviewers can open the file.</p>
                </div>
              </div>
              {formError && <PageBanner variant="error">{formError}</PageBanner>}
              <div className="flex flex-wrap gap-2 border-t border-slate-200/80 pt-4">
                <Button
                  type="button"
                  disabled={createDocMutation.isPending || !fileName.trim() || !fileUrl.trim()}
                  onClick={() => {
                    const name = fileName.trim();
                    const url = fileUrl.trim();
                    if (!name || !url) {
                      setFormError("File name and file URL are required.");
                      return;
                    }
                    setFormError(null);
                    createDocMutation.mutate();
                  }}
                >
                  {createDocMutation.isPending ? "Saving…" : "Save metadata"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
