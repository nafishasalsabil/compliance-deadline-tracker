import { Link, useParams } from "react-router-dom";

import { InstanceDetailPanel } from "./components/InstanceDetailPanel";
import { PageHeader, PageShell } from "@/shared/layout/PageShell";
import { Button } from "@/shared/ui/button";

/**
 * Full-page instance detail (same content as the instances drawer).
 */
export function ComplianceInstanceDetailPage() {
  const { instanceId } = useParams();

  if (!instanceId) {
    return (
      <PageShell>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
          Missing instance id.
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Instance detail"
        description="Review due date, workflow, evidence, and notes for this occurrence."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/instances">← Back to instances</Link>
          </Button>
        }
      />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <InstanceDetailPanel instanceId={instanceId} />
      </div>
    </PageShell>
  );
}
