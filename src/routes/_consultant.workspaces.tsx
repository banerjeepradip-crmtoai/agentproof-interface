import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/agentproof";
import { crmLabel, formatDate, workspacesQuery } from "@/lib/workspaces";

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
  const { data, isPending, error } = useQuery(workspacesQuery);
  return (
    <>
      <PageHeader title="Workspaces" description="Client CRMs you are assessing and monitoring." />
      {isPending ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading workspaces…</p></Panel>
      ) : error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{error.message}</p></Panel>
      ) : data.length === 0 ? (
        <Panel className="py-16 text-center"><p className="font-medium">No workspaces yet</p></Panel>
      ) : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                {["Client", "Country", "CRM", "Region", "Plan", "Status", "DPA signed", "Next scan"].map((h) => (
                  <th key={h} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((w) => (
                <tr key={w.id}>
                  <td className="px-4 py-2">
                    <Link to="/w/$id" params={{ id: w.id }} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
                      {w.client_name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{w.country ?? "—"}</td>
                  <td className="px-4 py-2">{crmLabel(w.crm_type)}</td>
                  <td className="px-4 py-2 font-mono">{w.data_region ?? "—"}</td>
                  <td className="px-4 py-2 capitalize">{w.plan}</td>
                  <td className="px-4 py-2 capitalize">{w.status}</td>
                  <td className="px-4 py-2 font-mono">{formatDate(w.dpa_signed_at)}</td>
                  <td className="px-4 py-2 font-mono">{formatDate(w.next_scan_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
