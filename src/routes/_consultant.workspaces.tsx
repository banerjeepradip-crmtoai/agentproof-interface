import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader, Panel } from "@/components/agentproof";
import { NewWorkspaceDialog } from "@/components/new-workspace-dialog";
import { WorkspaceSettingsButton } from "@/components/workspace-settings";
import { cn } from "@/lib/utils";
import { PLANS, crmLabel, formatDate, latestScoresQuery, workspacesQuery } from "@/lib/workspaces";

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

type Filter = "all" | "hubspot" | "zoho";

const statusCls: Record<string, string> = {
  active: "bg-accent text-accent-foreground",
  paused: "bg-sev-medium-bg text-sev-medium-fg",
  closed: "bg-sev-low-bg text-sev-low-fg",
};
const chip = "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold";

function WorkspacesPage() {
  const navigate = useNavigate();
  const { data, isPending, error } = useQuery(workspacesQuery);
  const { data: scores = {} } = useQuery(latestScoresQuery);
  const [filter, setFilter] = useState<Filter>("all");
  const rows = (data ?? []).filter((w) => filter === "all" || w.crm_type === filter);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="[&>header]:mb-0">
          <PageHeader title="Workspaces" description="Client CRMs you are assessing and monitoring." />
        </div>
        <NewWorkspaceDialog />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {PLANS.map((p) => (
          <Panel key={p}>
            <p className="text-sm capitalize text-muted-foreground">{p}</p>
            <p className="mt-1 font-mono text-3xl font-semibold">{data ? data.filter((w) => w.plan === p).length : "—"}</p>
          </Panel>
        ))}
      </div>

      <div role="group" aria-label="Filter by CRM" className="mb-4 flex gap-2">
        {(["all", "hubspot", "zoho"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              "min-h-11 rounded-lg border px-4 text-sm font-medium",
              filter === f ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted",
            )}
          >
            {f === "all" ? "All" : crmLabel(f)}
          </button>
        ))}
      </div>

      {isPending ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading workspaces…</p></Panel>
      ) : error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{error.message}</p></Panel>
      ) : rows.length === 0 ? (
        <Panel className="py-16 text-center"><p className="font-medium">No workspaces yet</p></Panel>
      ) : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                {["Client", "CRM", "Region", "Plan", "Score", "Next scan", "Status", ""].map((h, i) => (
                  <th key={i} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{h || <span className="sr-only">Actions</span>}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((w) => {
                const score = scores[w.id];
                return (
                  <tr
                    key={w.id}
                    className="cursor-pointer hover:bg-muted/60"
                    onClick={() => navigate({ to: "/w/$id", params: { id: w.id } })}
                  >
                    <td className="px-4 py-2">
                      <Link
                        to="/w/$id"
                        params={{ id: w.id }}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex min-h-11 flex-col justify-center font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {w.client_name}
                        <span className="text-xs font-normal text-muted-foreground">{w.country ?? "—"}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-2">{crmLabel(w.crm_type)}</td>
                    <td className="px-4 py-2 font-mono">{w.data_region ?? "—"}</td>
                    <td className="px-4 py-2 capitalize">{w.plan}</td>
                    <td className="px-4 py-2 font-mono">{score ?? "—"}</td>
                    <td className="px-4 py-2 font-mono">{formatDate(w.next_scan_at)}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1">
                        <span className={cn(chip, "capitalize", statusCls[w.status])}>{w.status}</span>
                        {!w.dpa_signed_at && <span className={cn(chip, "bg-sev-high-bg text-sev-high-fg")}>DPA not signed</span>}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <WorkspaceSettingsButton workspaceId={w.id} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
