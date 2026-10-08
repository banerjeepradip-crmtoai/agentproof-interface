import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { latestScanQuery, scanIssuesQuery, workspaceQuery } from "@/lib/workspaces";

export const Route = createFileRoute("/_consultant/w/$id/issues/")({
  head: () => ({
    meta: [
      { title: "Issues — AgentProof" },
      { name: "description", content: "Data quality checks failing in this CRM workspace." },
      { property: "og:title", content: "Issues — AgentProof" },
      { property: "og:description", content: "Data quality checks failing in this CRM workspace." },
    ],
  }),
  component: Issues,
});

function Issues() {
  const { id } = Route.useParams();
  const { data: ws } = useQuery(workspaceQuery(id));
  const scanQ = useQuery(latestScanQuery(id));
  const scan = scanQ.data;
  const q = useQuery({ ...scanIssuesQuery(scan?.id ?? ""), enabled: !!scan });

  return (
    <>
      <PageHeader title="Issues" description={ws?.client_name ?? ""} />
      {scanQ.isPending || (scan && q.isPending) ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>
      ) : scanQ.error || q.error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{(scanQ.error ?? q.error)?.message}</p></Panel>
      ) : !scan ? (
        <Panel className="py-16 text-center"><p className="font-medium">No scan yet</p></Panel>
      ) : !q.data || q.data.length === 0 ? (
        <Panel className="py-16 text-center"><p className="font-medium">No failing checks in the latest scan</p></Panel>
      ) : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Check</th>
                <th scope="col" className="px-4 py-3 font-medium">Object</th>
                <th scope="col" className="px-4 py-3 font-medium">Severity</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Affected</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {q.data.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2">
                    <Link to="/w/$id/issues/$checkResultId" params={{ id, checkResultId: c.id }} className="inline-flex min-h-11 flex-col justify-center font-medium text-primary underline-offset-4 hover:underline">
                      {c.name}
                      <span className="font-mono text-xs font-normal text-muted-foreground">{c.check_id}</span>
                    </Link>
                  </td>
                  <td className="px-4 py-2">{c.object}</td>
                  <td className="px-4 py-2">{c.severity ? <SeverityChip severity={c.severity} /> : "—"}</td>
                  <td className="px-4 py-2 text-right font-mono">{c.affected_count.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right font-mono">{c.total_count.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
