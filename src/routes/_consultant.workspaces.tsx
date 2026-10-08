import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/agentproof";
import { workspaces } from "@/lib/placeholder-data";

export const Route = createFileRoute("/_consultant/workspaces")({
  head: () => ({
    meta: [
      { title: "Workspaces — AgentProof" },
      { name: "description", content: "All client CRM workspaces in AgentProof." },
      { property: "og:title", content: "Workspaces — AgentProof" },
      { property: "og:description", content: "All client CRM workspaces in AgentProof." },
    ],
  }),
  component: WorkspacesPage,
});

function WorkspacesPage() {
  return (
    <>
      <PageHeader title="Workspaces" description="Client CRMs you are assessing and monitoring." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {workspaces.map((w) => (
          <Panel key={w.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{w.client}</h2>
                <p className="text-sm text-muted-foreground">{w.crm}</p>
              </div>
              <span className="font-mono text-2xl font-semibold text-primary">{w.score}</span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-muted-foreground">Open issues</dt><dd className="font-mono">{w.openIssues}</dd></div>
              <div><dt className="text-muted-foreground">Last scan</dt><dd className="font-mono">{w.lastScan}</dd></div>
            </dl>
            <Link to="/w/$id" params={{ id: w.id }} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
              Open workspace
            </Link>
          </Panel>
        ))}
      </div>
    </>
  );
}
