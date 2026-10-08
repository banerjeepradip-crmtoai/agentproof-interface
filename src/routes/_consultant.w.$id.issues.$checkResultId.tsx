import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { getCheckResult } from "@/lib/placeholder-data";

export const Route = createFileRoute("/_consultant/w/$id/issues/$checkResultId")({
  head: () => ({
    meta: [
      { title: "Issue detail — AgentProof" },
      { name: "description", content: "Details of a failing CRM data quality check." },
      { property: "og:title", content: "Issue detail — AgentProof" },
      { property: "og:description", content: "Details of a failing CRM data quality check." },
    ],
  }),
  component: IssueDetail,
});

function IssueDetail() {
  const { id, checkResultId } = Route.useParams();
  const c = getCheckResult(checkResultId);
  const back = (
    <Link to="/w/$id/issues" params={{ id }} className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
      ← Back to issues
    </Link>
  );
  if (!c) return <>{back}<PageHeader title="Issue not found" /></>;
  return (
    <>
      {back}
      <PageHeader title={c.check} description={`${c.object} · `} />
      <p className="-mt-5 mb-6 font-mono text-sm text-muted-foreground">{c.id}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Panel><p className="text-sm text-muted-foreground">Severity</p><div className="mt-2"><SeverityChip severity={c.severity} /></div></Panel>
        <Panel><p className="text-sm text-muted-foreground">Affected records</p><p className="mt-1 font-mono text-2xl font-semibold">{c.affected.toLocaleString()}</p></Panel>
        <Panel><p className="text-sm text-muted-foreground">Share of total</p><p className="mt-1 font-mono text-2xl font-semibold">{((c.affected / c.total) * 100).toFixed(1)}%</p></Panel>
      </div>
      <Panel className="mt-4"><h2 className="font-semibold">Why it matters</h2><p className="mt-2 text-sm text-muted-foreground">{c.detail}</p></Panel>
    </>
  );
}
