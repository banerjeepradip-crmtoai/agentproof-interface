import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { ConnectionCard } from "@/components/connection-card";
import { ScoreCards } from "@/components/score-cards";
import { WorkspaceSettingsButton } from "@/components/workspace-settings";
import { crmLabel, latestScanQuery, scanIssuesQuery, workspaceQuery } from "@/lib/workspaces";

export const Route = createFileRoute("/_consultant/w/$id/")({
  head: () => ({
    meta: [
      { title: "Readiness dashboard — AgentProof" },
      { name: "description", content: "CRM AI-readiness score and top issues for this workspace." },
      { property: "og:title", content: "Readiness dashboard — AgentProof" },
      { property: "og:description", content: "CRM AI-readiness score and top issues for this workspace." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { id } = Route.useParams();
  const { data: ws } = useQuery(workspaceQuery(id));
  const scanQ = useQuery(latestScanQuery(id));
  const scan = scanQ.data;
  const issuesQ = useQuery({ ...scanIssuesQuery(scan?.id ?? ""), enabled: !!scan });

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="[&>header]:mb-0">
          <PageHeader title={ws?.client_name ?? "Readiness dashboard"} description={ws ? `Readiness dashboard · ${crmLabel(ws.crm_type)}` : ""} />
        </div>
        <WorkspaceSettingsButton workspaceId={id} />
      </div>

      {scanQ.error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{scanQ.error.message}</p></Panel>
      ) : scanQ.isPending ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>
      ) : (
        <>
          <ScoreCards
            scan={scan}
            extra={
              <Panel>
                <p className="text-sm text-muted-foreground">Open issues</p>
                <p className="mt-1 font-mono text-3xl font-semibold">{scan && issuesQ.data ? issuesQ.data.length : "—"}</p>
              </Panel>
            }
          />
          <Panel className="mt-6">
            <h2 className="mb-3 font-semibold">Top issues</h2>
            {!scan ? (
              <div className="py-8 text-center">
                <p className="font-medium">No scan yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Scores and issues appear after the first completed scan.</p>
              </div>
            ) : issuesQ.isPending ? (
              <p role="status" className="text-sm text-muted-foreground">Loading…</p>
            ) : issuesQ.error ? (
              <p role="alert" className="text-sm text-destructive">{issuesQ.error.message}</p>
            ) : issuesQ.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No failing checks in the latest scan.</p>
            ) : (
              <ul className="divide-y divide-border">
                {issuesQ.data.slice(0, 5).map((c) => (
                  <li key={c.id}>
                    <Link to="/w/$id/issues/$checkResultId" params={{ id, checkResultId: c.id }} className="flex min-h-11 items-center gap-3 py-2 hover:text-primary">
                      {c.severity && <SeverityChip severity={c.severity} />}
                      <span className="flex-1 text-sm">{c.name} <span className="text-muted-foreground">· {c.object}</span></span>
                      <span className="font-mono text-sm text-muted-foreground">{c.affected_count.toLocaleString()}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
      <div className="mt-6"><ConnectionCard workspaceId={id} /></div>
    </>
  );
}
