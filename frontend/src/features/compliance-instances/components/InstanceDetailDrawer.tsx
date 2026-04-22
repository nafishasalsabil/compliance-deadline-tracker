import { useEffect } from "react";

import type { ComplianceInstance } from "../types";
import { InstanceDetailPanel } from "./InstanceDetailPanel";

export function InstanceDetailDrawer({
  open,
  instanceId,
  preview,
  onClose,
}: {
  open: boolean;
  instanceId: string | null;
  preview: ComplianceInstance | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !instanceId) return null;

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px] transition-opacity"
        aria-label="Close panel"
        onClick={onClose}
      />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl shadow-slate-900/10">
        <InstanceDetailPanel instanceId={instanceId} preview={preview ?? undefined} onClose={onClose} />
      </aside>
    </div>
  );
}
