import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { ConnectionCard } from "@/components/connection-card";
import { RunScanControl, ScanFailedBanner } from "@/components/run-scan";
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
        <div className="flex flex-wrap items-start gap-2">
          <RunScanControl workspaceId={id} />
          <WorkspaceSettingsButton workspaceId={id} />
        </div>
      </div>

      <ScanFailedBanner workspaceId={id} />

      {scanQ.error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{scanQ.error.message}</p></Panel>
      ) : scanQ.isPending ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>
      ) : (
        <>
          <ScoreCards
            scan={scan}
            withTime
            extra={
              <Panel>
                <p className="text-sm text-muted-foreground">Open issues</p>
                <p className="mt-1 font-mono text-3xl font-semibold">{scan && issuesQ.data ? issuesQ.data.length : "—"}</p>
              </Panel>
            }
          />
          <Panel className="mt-6 p-0">
            <h2 className="px-5 pt-5 font-semibold">Top issues</h2>
            {!scan ? (
              <div className="px-5 py-10 text-center">
                <p className="font-medium">No scan yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Scores and issues appear after the first completed scan.</p>
              </div>
            ) : issuesQ.isPending ? (
              <p role="status" className="p-5 text-sm text-muted-foreground">Loading…</p>
            ) : issuesQ.error ? (
              <p role="alert" className="p-5 text-sm text-destructive">{issuesQ.error.message}</p>
            ) : issuesQ.data.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">No issues in the latest scan.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[44rem] text-sm">
                  <thead className="border-y border-border text-left text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-medium">Issue</th>
                      <th scope="col" className="px-5 py-3 font-medium">Object</th>
                      <th scope="col" className="px-5 py-3 text-right font-medium">Affected / total</th>
                      <th scope="col" className="px-5 py-3 font-medium">Severity</th>
                      <th scope="col" className="px-5 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {issuesQ.data.slice(0, 10).map((c) => (
                      <tr key={c.id}>
                        <td className="px-5 py-2">{c.name} <span className="text-muted-foreground">· {c.object}</span></td>
                        <td className="px-5 py-2">{c.object}</td>
                        <td className="whitespace-nowrap px-5 py-2 text-right font-mono">
                          {c.affected_count.toLocaleString()} / {c.total_count.toLocaleString()}
                        </td>
                        <td className="px-5 py-2">{c.severity && <SeverityChip severity={c.severity} />}</td>
                        <td className="px-5 py-2 text-right">
                          <Link
                            to="/w/$id/issues/$checkResultId"
                            params={{ id, checkResultId: c.id }}
                            className="inline-flex min-h-11 items-center px-2 font-medium text-primary underline-offset-4 hover:underline"
                          >
                            View<span className="sr-only"> {c.name}</span>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
      <div className="mt-6"><ConnectionCard workspaceId={id} /></div>
    </>
  );
}
