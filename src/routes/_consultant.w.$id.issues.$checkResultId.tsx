import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { issueQuery } from "@/lib/workspaces";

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
  const { data: c, isPending, error } = useQuery(issueQuery(checkResultId));
  const back = (
    <Link to="/w/$id/issues" params={{ id }} className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
      ← Back to issues
    </Link>
  );
  if (isPending) return <>{back}<Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel></>;
  if (error) return <>{back}<Panel><p role="alert" className="text-sm text-destructive">{error.message}</p></Panel></>;
  if (!c) return <>{back}<PageHeader title="Issue not found" /></>;
  const share = c.total_count > 0 ? `${((c.affected_count / c.total_count) * 100).toFixed(1)}%` : "—";
  return (
    <>
      {back}
      <PageHeader title={c.name} description={c.object} />
      <p className="-mt-5 mb-6 font-mono text-sm text-muted-foreground">{c.check_id}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Panel><p className="text-sm text-muted-foreground">Severity</p><div className="mt-2">{c.severity ? <SeverityChip severity={c.severity} /> : "—"}</div></Panel>
        <Panel><p className="text-sm text-muted-foreground">Affected records</p><p className="mt-1 font-mono text-2xl font-semibold">{c.affected_count.toLocaleString()}</p></Panel>
        <Panel><p className="text-sm text-muted-foreground">Share of total</p><p className="mt-1 font-mono text-2xl font-semibold">{share}</p></Panel>
      </div>
      {c.description && <Panel className="mt-4"><h2 className="font-semibold">Why it matters</h2><p className="mt-2 text-sm text-muted-foreground">{c.description}</p></Panel>}
    </>
  );
}
