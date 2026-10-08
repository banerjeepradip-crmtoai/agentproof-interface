import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, SeverityChip } from "@/components/agentproof";
import type { Json } from "@/lib/database.types";
import {
  activeConnectionQuery,
  doneScansQuery,
  formatThresholds,
  hubspotRecordUrl,
  issueDetailQuery,
  workspaceQuery,
  type IssueDetail as Issue,
} from "@/lib/workspaces";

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

const pct = (a: number, t: number) => (t > 0 ? `${((a / t) * 100).toFixed(1)}%` : "—");

type Kind = "completeness" | "consistency" | "adoption" | "duplicates" | "other";
function kindOf(checkId: string): Kind {
  const k = checkId.toLowerCase();
  if (k.includes("complete")) return "completeness";
  if (k.includes("consisten")) return "consistency";
  if (k.includes("adoption")) return "adoption";
  if (k.includes("duplicate") || k.includes("dedup")) return "duplicates";
  return "other";
}

const asObj = (j: Json | undefined): Record<string, Json | undefined> | null =>
  j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, Json | undefined>) : null;

/** Numeric entries only — never renders record contents. */
function numericRows(obj: Record<string, Json | undefined> | null, keys?: string[]): [string, number][] {
  if (!obj) return [];
  const entries = keys ? keys.map((k) => [k, obj[k]] as const) : Object.entries(obj);
  return entries.filter((e): e is readonly [string, number] => typeof e[1] === "number").map(([k, v]) => [k, v]);
}

function DetailsTable({ c }: { c: Issue }) {
  const kind = kindOf(c.check_id);
  if (kind === "duplicates") return null;
  const d = asObj(c.details);
  let rows: [string, number][] = [];
  let head = "Field";
  if (kind === "completeness") {
    rows = numericRows(asObj(d?.["missing"]) ?? asObj(d?.["fields"]) ?? d);
  } else if (kind === "consistency") {
    rows = numericRows(d, ["invalid_email", "invalid_phone"]);
    head = "Problem";
  } else if (kind === "adoption") {
    rows = numericRows(d, ["no_owner", "inactive_open_deals"]);
    head = "Problem";
  } else {
    rows = numericRows(d);
    head = "Measure";
  }
  if (!rows.length) return null;
  const label = (k: string) => k.replace(/_/g, " ");
  return (
    <Panel className="mt-4 p-0">
      <h2 className="px-5 pt-5 font-semibold">Details</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-y border-border text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-5 py-3 font-medium">{head}</th>
              <th scope="col" className="px-5 py-3 text-right font-medium">{kind === "completeness" ? "Missing" : "Count"}</th>
              <th scope="col" className="px-5 py-3 text-right font-medium">% of total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(([k, v]) => (
              <tr key={k}>
                <td className={kind === "completeness" ? "px-5 py-2 font-mono" : "px-5 py-2 capitalize"}>{kind === "completeness" ? k : label(k)}</td>
                <td className="px-5 py-2 text-right font-mono">{v.toLocaleString()}</td>
                <td className="px-5 py-2 text-right font-mono">{pct(v, c.total_count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function IssueDetail() {
  const { id, checkResultId } = Route.useParams();
  const { data: c, isPending, error } = useQuery(issueDetailQuery(checkResultId));
  const { data: ws } = useQuery(workspaceQuery(id));
  const { data: conn } = useQuery(activeConnectionQuery(id));
  const { data: scans } = useQuery(doneScansQuery(id));
  const back = (
    <Link to="/w/$id/issues" params={{ id }} className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
      ← Back to issues
    </Link>
  );
  if (isPending) return <>{back}<Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel></>;
  if (error) return <>{back}<Panel><p role="alert" className="text-sm text-destructive">{error.message}</p></Panel></>;
  if (!c) return <>{back}<h1 className="text-2xl font-semibold">Issue not found</h1></>;

  const thresholds = formatThresholds(c.thresholds);
  const ids = c.sample_record_ids.slice(0, 10);
  const isLatest = scans?.[0]?.id === c.scan_id;

  return (
    <>
      {back}
      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{c.name} · {c.object}</h1>
          {c.severity && <SeverityChip severity={c.severity} />}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-mono text-foreground">{c.affected_count.toLocaleString()}</span> of{" "}
          <span className="font-mono text-foreground">{c.total_count.toLocaleString()}</span> affected (<span className="font-mono">{pct(c.affected_count, c.total_count)}</span>)
        </p>
      </header>

      <Panel>
        <h2 className="font-semibold">The rule</h2>
        {c.description && <p className="mt-2 text-sm">{c.description}</p>}
        <p className="mt-2 font-mono text-sm text-muted-foreground">{c.check_id}</p>
        {thresholds && <p className="mt-2 text-sm text-muted-foreground">{thresholds}</p>}
      </Panel>

      <DetailsTable c={c} />

      {kindOf(c.check_id) === "duplicates" && (
        <Panel className="mt-4 bg-accent">
          <h2 className="font-semibold">How to fix</h2>
          <p className="mt-2 text-sm">
            Merge duplicates in HubSpot — open a record and use Actions → Merge (any plan), or Data Management → Duplicates
            (Professional/Enterprise). AgentProof is read-only and never merges records.
          </p>
        </Panel>
      )}

      <Panel className="mt-4">
        <h2 className="font-semibold">Example records</h2>
        {ids.length > 0 ? (
          <>
            <ul className="mt-3 divide-y divide-border">
              {ids.map((rid) => {
                const url = hubspotRecordUrl(conn?.portal_id, c.object, rid);
                return (
                  <li key={rid} className="flex min-h-11 flex-wrap items-center justify-between gap-3 py-1">
                    <span className="font-mono text-sm">{rid}</span>
                    {url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
                        Open in HubSpot ↗<span className="sr-only"> (record {rid}, opens in a new tab)</span>
                      </a>
                    ) : (
                      <span className="text-sm text-muted-foreground">No HubSpot link available</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Only record IDs are stored. Opening a record requires access to the client's HubSpot.</p>
          </>
        ) : ws && ws.store_sample_ids === false ? (
          <p className="mt-2 text-sm text-muted-foreground">Example record IDs are switched off for this workspace.</p>
        ) : !isLatest || c.affected_count > 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Example IDs have expired (kept for <span className="font-mono">{ws?.sample_id_retention_days ?? "—"}</span> days).
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No example records.</p>
        )}
      </Panel>
    </>
  );
}
