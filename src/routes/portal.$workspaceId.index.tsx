import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/agentproof";
import { getWorkspace } from "@/lib/placeholder-data";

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
  const ws = getWorkspace(Route.useParams().workspaceId);
  return (
    <>
      <PageHeader title="Overview" description="Your CRM's readiness for built-in AI agents." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Panel><p className="text-sm text-muted-foreground">Readiness score</p><p className="mt-1 font-mono text-3xl font-semibold text-primary">{ws.score}<span className="text-base text-muted-foreground">/100</span></p></Panel>
        <Panel><p className="text-sm text-muted-foreground">Last monthly check</p><p className="mt-1 font-mono text-3xl font-semibold">{ws.lastScan}</p></Panel>
      </div>
    </>
  );
}
