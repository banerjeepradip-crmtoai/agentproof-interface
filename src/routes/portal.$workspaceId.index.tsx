import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/agentproof";
import { ScoreCards } from "@/components/score-cards";
import { latestScanQuery } from "@/lib/workspaces";

export const Route = createFileRoute("/portal/$workspaceId/")({
  head: () => ({
    meta: [
      { title: "Overview — Client portal" },
      { name: "description", content: "Your CRM AI-readiness at a glance." },
      { property: "og:title", content: "Overview — Client portal" },
      { property: "og:description", content: "Your CRM AI-readiness at a glance." },
    ],
  }),
  component: Overview,
});

function Overview() {
  const { workspaceId } = Route.useParams();
  const { data: scan, isPending, error } = useQuery(latestScanQuery(workspaceId));
  return (
    <>
      <PageHeader title="Overview" description="Your CRM's readiness for built-in AI agents." />
      {error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{error.message}</p></Panel>
      ) : isPending ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>
      ) : (
        <>
          <ScoreCards scan={scan} lastLabel="Last check" />
          {!scan && (
            <Panel className="mt-6 py-12 text-center">
              <p className="font-medium">No scan yet</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Your first readiness snapshot will appear here once InsightBridge has run it.
              </p>
            </Panel>
          )}
        </>
      )}
    </>
  );
}
