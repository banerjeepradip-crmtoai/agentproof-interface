import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel, SeverityChip } from "@/components/agentproof";
import { checkResults, getWorkspace } from "@/lib/placeholder-data";
import { crmLabel, workspaceQuery } from "@/lib/workspaces";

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
  const ws = getWorkspace(id);
  const { data: real } = useQuery(workspaceQuery(id));
  const name = real ? `${real.client_name} · ${crmLabel(real.crm_type)}` : "";
  return (
    <>
      <PageHeader title="Issues" description={`${real?.client_name ?? ""} · ${checkResults.length} failing checks (sample data)`} />
      <Panel className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">ID</th>
              <th scope="col" className="px-4 py-3 font-medium">Check</th>
              <th scope="col" className="px-4 py-3 font-medium">Object</th>
              <th scope="col" className="px-4 py-3 font-medium">Severity</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Affected</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {checkResults.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2 font-mono text-muted-foreground">{c.id}</td>
                <td className="px-4 py-2">
                  <Link to="/w/$id/issues/$checkResultId" params={{ id, checkResultId: c.id }} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
                    {c.check}
                  </Link>
                </td>
                <td className="px-4 py-2">{c.object}</td>
                <td className="px-4 py-2"><SeverityChip severity={c.severity} /></td>
                <td className="px-4 py-2 text-right font-mono">{c.affected.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </>
  );
}
