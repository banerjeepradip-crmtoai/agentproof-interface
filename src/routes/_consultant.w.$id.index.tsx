import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { checkResults, getWorkspace } from "@/lib/placeholder-data";
import { crmLabel, workspaceQuery } from "@/lib/workspaces";
import { WorkspaceSettingsButton } from "@/components/workspace-settings";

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
  const ws = getWorkspace(id);
  const { data: real } = useQuery(workspaceQuery(id));
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="[&>header]:mb-0"><PageHeader title={real?.client_name ?? "Readiness dashboard"} description={real ? `Readiness dashboard · ${crmLabel(real.crm_type)}` : ""} /></div>
        <WorkspaceSettingsButton workspaceId={id} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Panel><p className="text-sm text-muted-foreground">Readiness score</p><p className="mt-1 font-mono text-3xl font-semibold text-primary">{ws.score}<span className="text-base text-muted-foreground">/100</span></p></Panel>
        <Panel><p className="text-sm text-muted-foreground">Open issues</p><p className="mt-1 font-mono text-3xl font-semibold">{ws.openIssues}</p></Panel>
        <Panel><p className="text-sm text-muted-foreground">Last scan</p><p className="mt-1 font-mono text-3xl font-semibold">{ws.lastScan}</p></Panel>
      </div>
      <Panel className="mt-6">
        <h2 className="mb-3 font-semibold">Top issues</h2>
        <ul className="divide-y divide-border">
          {checkResults.slice(0, 3).map((c) => (
            <li key={c.id}>
              <Link to="/w/$id/issues/$checkResultId" params={{ id, checkResultId: c.id }} className="flex min-h-11 items-center gap-3 py-2 hover:text-primary">
                <SeverityChip severity={c.severity} />
                <span className="flex-1 text-sm">{c.check}</span>
                <span className="font-mono text-sm text-muted-foreground">{c.affected.toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
