import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Info } from "lucide-react";
import { Panel } from "@/components/agentproof";
import { Tooltip as UiTooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  PROFILES,
  READY_THRESHOLD,
  checkConfigsQuery,
  checkWeightsQuery,
  formatDate,
  profileScoreQuery,
  scanCountsQuery,
  subScores,
  type DoneScan,
  type ProfileId,
} from "@/lib/workspaces";

export function ScoreRing({ score, size = 140 }: { score: number | null | undefined; size?: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const v = score == null ? 0 : Math.max(0, Math.min(100, score));
  const ready = score != null && score >= READY_THRESHOLD;
  const label = score == null ? "Readiness score not available" : `Readiness score ${Math.round(score)} out of 100`;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label} className="shrink-0">
      <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-border" />
      {score != null && (
        <circle
          cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 60 60)"
          className={ready ? "stroke-primary" : "stroke-warn"}
        />
      )}
      <text x="60" y="58" textAnchor="middle" dominantBaseline="middle" className="fill-foreground font-mono text-[28px] font-semibold">
        {score == null ? "—" : Math.round(score)}
      </text>
      <text x="60" y="82" textAnchor="middle" className="fill-muted-foreground text-[11px]">/100</text>
    </svg>
  );
}

const READY_INFO = "Measures whether the CRM data is good enough for HubSpot's AI agents (Breeze) to work reliably. Agent setup itself happens in HubSpot.";

export function ReadyLine({ score }: { score: number | null | undefined }) {
  return (
    <div className="space-y-1 text-sm">
      <p className="flex items-center gap-1 text-muted-foreground">
        Data ready for AI agents at <span className="font-mono">{READY_THRESHOLD}</span>
        <TooltipProvider>
          <UiTooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`About this threshold: ${READY_INFO}`} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
                <Info className="h-4 w-4" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">{READY_INFO}</TooltipContent>
          </UiTooltip>
        </TooltipProvider>
      </p>
      {score != null && (
        <p className={cn("font-semibold", score >= READY_THRESHOLD ? "text-primary" : "text-warn")}>
          {score >= READY_THRESHOLD ? "Data ready for AI agents" : "Not ready for AI agents yet"}
        </p>
      )}
    </div>
  );
}

export function Delta({ now, prev }: { now: number | null | undefined; prev: number | null | undefined }) {
  if (now == null || prev == null) return <span className="font-mono text-sm text-muted-foreground" aria-label="No previous scan">—</span>;
  const d = Math.round((now - prev) * 10) / 10;
  if (d === 0) return <span className="font-mono text-sm text-muted-foreground">±0</span>;
  const up = d > 0;
  return (
    <span className={cn("font-mono text-sm font-medium", up ? "text-primary" : "text-warn")} aria-label={`${up ? "Up" : "Down"} ${Math.abs(d)} since previous scan`}>
      {up ? "▲" : "▼"} {Math.abs(d)}
    </span>
  );
}

export function ReadinessCard({ latest, previous, profile, onProfile }: {
  latest: DoneScan; previous: DoneScan | undefined; profile: ProfileId; onProfile: (p: ProfileId) => void;
}) {
  const now = useQuery(profileScoreQuery(latest.id, profile));
  const prev = useQuery(profileScoreQuery(previous?.id, profile));
  const score = now.data;
  return (
    <Panel>
      <h2 className="font-semibold">Readiness score</h2>
      <div role="group" aria-label="Score profile" className="mt-3 flex flex-wrap gap-1 rounded-lg border border-border p-1">
        {PROFILES.map((p) => (
          <button
            key={p.id} type="button" aria-pressed={profile === p.id} onClick={() => onProfile(p.id)}
            className={cn("min-h-11 flex-1 rounded-md px-3 text-sm font-medium", profile === p.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        {now.error ? <p role="alert" className="text-sm text-destructive">{now.error.message}</p> : <ScoreRing score={now.isPending ? undefined : score} />}
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Change vs previous scan: <Delta now={score} prev={previous ? prev.data : null} /></p>
          <ReadyLine score={score} />
        </div>
      </div>
    </Panel>
  );
}

export function TrendCard({ scans }: { scans: DoneScan[] }) {
  const points = [...scans].reverse().filter((s) => s.overall_score != null).map((s) => ({ date: formatDate(s.finished_at), score: Math.round(s.overall_score!) }));
  const summary = points.map((p) => `${p.date}: ${p.score}`).join(", ");
  return (
    <Panel>
      <h2 className="font-semibold">Trend</h2>
      {points.length < 2 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Run more scans to see a trend</p>
      ) : (
        <div className="mt-3 h-52" role="img" aria-label={`Overall score over the last ${points.length} scans: ${summary}. Agent-ready threshold ${READY_THRESHOLD}.`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
              <Tooltip />
              <ReferenceLine y={READY_THRESHOLD} stroke="var(--warn)" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="score" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

export function SubScoreCards({ latest, previous, profile }: { latest: DoneScan; previous: DoneScan | undefined; profile: ProfileId }) {
  const cfg = useQuery(checkConfigsQuery);
  const now = useQuery(scanCountsQuery(latest.id));
  const prev = useQuery(scanCountsQuery(previous?.id));
  const weights = useQuery(checkWeightsQuery(profile));
  const profileLabel = PROFILES.find((p) => p.id === profile)!.label;
  if (cfg.isPending || now.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  if (cfg.error || now.error) return <p role="alert" className="text-sm text-destructive">{(cfg.error ?? now.error)!.message}</p>;
  const cur = subScores(now.data);
  const old = previous && prev.data ? subScores(prev.data) : {};
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cfg.data.map((c) => {
        const s = cur[c.check_id] ?? null;
        return (
          <Panel key={c.check_id}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-medium">{c.name}</h3>
              {c.enabled && <Delta now={s} prev={old[c.check_id]} />}
            </div>
            {!c.enabled ? (
              <p className="mt-2 text-sm text-muted-foreground">Not configured</p>
            ) : (
              <>
                <p className="mt-1 font-mono text-2xl font-semibold">{s == null ? "—" : Math.round(s)}</p>
                <div className="mt-2 h-2 rounded-full bg-muted" role="img" aria-label={s == null ? "No data" : `${c.name} score ${Math.round(s)} out of 100`}>
                  {s != null && <div className={cn("h-2 rounded-full", s < 60 ? "bg-warn" : "bg-primary")} style={{ width: `${Math.max(0, Math.min(100, s))}%` }} />}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Weight in {profileLabel}: <span className="font-mono">{weights.data?.[c.check_id] ?? "—"}</span>
                </p>
              </>
            )}
          </Panel>
        );
      })}
    </div>
  );
}
