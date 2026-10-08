import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { ReadyLine, ScoreRing } from "@/components/readiness";
import { formatDate, latestScanQuery, scanIssuesQuery } from "@/lib/workspaces";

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
  const issuesQ = useQuery({ ...scanIssuesQuery(scan?.id ?? ""), enabled: !!scan });
  return (
    <>
      <PageHeader title="Overview" description="Your CRM's readiness for built-in AI agents." />
      {error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{error.message}</p></Panel>
      ) : isPending ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>
      ) : (
        <>
          <Panel>
            <h2 className="font-semibold">Readiness score</h2>
            <div className="mt-4 flex flex-wrap items-center gap-5">
              <ScoreRing score={scan?.overall_score ?? null} />
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Last check <span className="font-mono text-foreground">{scan ? formatDate(scan.finished_at) : "—"}</span></p>
                <ReadyLine score={scan?.overall_score} />
              </div>
            </div>
          </Panel>
          {!scan ? (
            <Panel className="mt-6 py-12 text-center">
              <p className="font-medium">No scan yet</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Your first readiness snapshot will appear here once InsightBridge has run it.
              </p>
            </Panel>
          ) : (
            <Panel className="mt-6 p-0">
              <h2 className="px-5 pt-5 font-semibold">Top issues</h2>
              {issuesQ.isPending ? (
                <p role="status" className="p-5 text-sm text-muted-foreground">Loading…</p>
              ) : issuesQ.error ? (
                <p role="alert" className="p-5 text-sm text-destructive">{issuesQ.error.message}</p>
              ) : issuesQ.data.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No issues in the latest scan.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border border-t border-border">
                  {issuesQ.data.slice(0, 3).map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                      <span className="flex-1">{c.name} <span className="text-muted-foreground">· {c.object}</span></span>
                      <span className="font-mono">{c.affected_count.toLocaleString()} / {c.total_count.toLocaleString()}</span>
                      {c.severity && <SeverityChip severity={c.severity} />}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </>
      )}
    </>
  );
}
