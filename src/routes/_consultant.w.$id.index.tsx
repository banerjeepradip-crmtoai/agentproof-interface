import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileDown } from "lucide-react";
import { useState } from "react";
import { Panel, SeverityChip } from "@/components/agentproof";
import { ConnectionCard } from "@/components/connection-card";
import { ReadinessCard, SubScoreCards, TrendCard } from "@/components/readiness";
import { RunScanControl, ScanFailedBanner } from "@/components/run-scan";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { WorkspaceSettingsButton } from "@/components/workspace-settings";
import { crmLabel, doneScansQuery, formatDate, formatDateTime, scanIssuesQuery, workspaceQuery, type ProfileId } from "@/lib/workspaces";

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

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium capitalize">{children}</span>;
}

function Dashboard() {
  const { id } = Route.useParams();
  const { data: ws } = useQuery(workspaceQuery(id));
  const scansQ = useQuery(doneScansQuery(id));
  const scan = scansQ.data?.[0];
  const previous = scansQ.data?.[1];
  const issuesQ = useQuery({ ...scanIssuesQuery(scan?.id ?? ""), enabled: !!scan });
  const [profile, setProfile] = useState<ProfileId>("overall");

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <ol className="flex flex-wrap items-center gap-1 text-muted-foreground">
          <li><Link to="/workspaces" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">Workspaces</Link></li>
          <li aria-hidden="true">›</li>
          <li aria-current="page" className="font-medium text-foreground">{ws?.client_name ?? "…"}</li>
        </ol>
      </nav>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{ws?.client_name ?? "Readiness dashboard"}</h1>
          {ws && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Chip>{crmLabel(ws.crm_type)}</Chip>
              <Chip><span className="font-mono">{ws.data_region ?? "—"}</span></Chip>
              <Chip>{ws.plan}</Chip>
              <Chip>Read-only connection</Chip>
            </div>
          )}
          <p className="mt-2 text-sm text-muted-foreground">
            Last scan <span className="font-mono text-foreground">{scan ? formatDateTime(scan.finished_at) : "—"}</span>
            {" · "}Next scan <span className="font-mono text-foreground">{formatDate(ws?.next_scan_at ?? null)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} aria-label="Export PDF — coming soon">
                  <Button variant="outline" disabled><FileDown aria-hidden="true" /> Export PDF</Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>Coming soon</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <RunScanControl workspaceId={id} />
          <WorkspaceSettingsButton workspaceId={id} />
        </div>
      </div>
      {ws?.plan === "snapshot" && <p className="mb-4 text-sm text-muted-foreground">Step 0 snapshot — results are deleted after 14 days.</p>}
      <div className="mb-4" />

      <ScanFailedBanner workspaceId={id} />

      {scansQ.error ? (
        <Panel><p role="alert" className="text-sm text-destructive">{scansQ.error.message}</p></Panel>
      ) : scansQ.isPending ? (
        <Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>
      ) : !scan ? (
        <Panel className="py-12 text-center">
          <p className="font-medium">No scan yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Scores and issues appear after the first completed scan.</p>
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <ReadinessCard latest={scan} previous={previous} profile={profile} onProfile={setProfile} />
            <TrendCard scans={scansQ.data} />
          </div>
          <h2 className="mb-3 mt-6 font-semibold">Sub-scores</h2>
          <SubScoreCards latest={scan} previous={previous} profile={profile} />
          <Panel className="mt-6 p-0">
            <h2 className="px-5 pt-5 font-semibold">Top issues</h2>
            {issuesQ.isPending ? (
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
      <p className="mt-6 text-xs text-muted-foreground">
        AgentProof stores scores, counts and up to 10 record IDs per issue. Full CRM records are never stored. Hosted in the EU (Frankfurt).
      </p>
    </>
  );
}
