import type { DashboardActivityLog } from "@/services/dashboard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ActivityFeed } from "./ActivityFeed";

export function RecentActivityTable({ rows }: { rows: DashboardActivityLog[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>A curated timeline of uploads, status changes, and template updates.</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {rows.length === 0 ? (
          <EmptyState
            title="No recent activity"
            description="Status changes, documents, and template edits will appear here as your team works through deadlines."
          />
        ) : (
          <div className="rounded-xl border border-neutral-200 bg-white px-3 py-4 sm:px-4">
            <ActivityFeed rows={rows} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
