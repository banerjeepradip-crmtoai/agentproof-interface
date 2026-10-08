import type { ReactNode } from "react";
import { Panel } from "@/components/agentproof";
import { formatDate, formatDateTime, type LatestScan } from "@/lib/workspaces";

/** Score + last-check cards from a real scan; shows "—" when there is none. */
export function ScoreCards({ scan, lastLabel = "Last scan", extra, withTime = false }: { scan: LatestScan | undefined; lastLabel?: string; extra?: ReactNode; withTime?: boolean }) {
  const score = scan?.overall_score;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Panel>
        <p className="text-sm text-muted-foreground">Readiness score</p>
        <p className="mt-1 font-mono text-3xl font-semibold text-primary">
          {score != null ? Math.round(score) : "—"}
          {score != null && <span className="text-base text-muted-foreground">/100</span>}
        </p>
      </Panel>
      <Panel>
        <p className="text-sm text-muted-foreground">{lastLabel}</p>
        <p className="mt-1 font-mono text-3xl font-semibold">{scan ? (withTime ? formatDateTime(scan.finished_at) : formatDate(scan.finished_at)) : "—"}</p>
      </Panel>
      {extra}
    </div>
  );
}
