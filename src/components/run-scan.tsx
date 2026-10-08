import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { getSupabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { currentScanQuery, hasConnectionQuery, isScanActive } from "@/lib/workspaces";

const hhmm = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

async function functionError(err: unknown): Promise<{ error?: string; scan_id?: string }> {
  const ctx = (err as { context?: unknown })?.context;
  if (ctx instanceof Response) {
    try {
      return (await ctx.json()) as { error?: string; scan_id?: string };
    } catch {
      /* ignore */
    }
  }
  return {};
}

/** Tracks the current scan; polls every 5s while queued/running. Reusable by the failure banner. */
export function useScanFollower(workspaceId: string) {
  const qc = useQueryClient();
  const q = useQuery({
    ...currentScanQuery(workspaceId),
    refetchInterval: (query) => (isScanActive(query.state.data) ? 5000 : false),
  });
  const prev = useRef<string | null>(null);
  useEffect(() => {
    const s = q.data;
    if (!s) return;
    const key = `${s.id}:${s.status}`;
    const was = prev.current;
    prev.current = key;
    // Only react to a transition we observed (not to the state on first load).
    if (!was || was === key || !was.startsWith(s.id)) {
      if (!(was && !was.startsWith(s.id) && (s.status === "done" || s.status === "failed"))) return;
    }
    if (s.status === "done") {
      toast.success(`Scan complete — score ${s.overall_score != null ? Math.round(s.overall_score) : "—"}`);
      qc.invalidateQueries({ queryKey: ["latest-scan", workspaceId] });
      qc.invalidateQueries({ queryKey: ["scan-issues"] });
      qc.invalidateQueries({ queryKey: ["latest-scores"] });
    }
  }, [q.data, qc, workspaceId]);
  return q;
}

export function RunScanControl({ workspaceId }: { workspaceId: string }) {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const scanQ = useScanFollower(workspaceId);
  const connQ = useQuery(hasConnectionQuery(workspaceId));
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile?.is_consultant) return null;
  const scan = scanQ.data;
  const active = isScanActive(scan);
  const connected = !!connQ.data;

  const run = async () => {
    setStarting(true);
    setError(null);
    const { data, error: fnErr } = await getSupabase().functions.invoke("scan-enqueue", {
      body: { workspace_id: workspaceId, type: "snapshot" },
    });
    const body: { error?: string; scan_id?: string } = fnErr ? await functionError(fnErr) : (data ?? {});
    setStarting(false);
    if (body.scan_id) {
      // New scan, or one already running — follow it either way.
      await qc.invalidateQueries({ queryKey: ["current-scan", workspaceId] });
      return;
    }
    setError(body.error ?? "Could not start the scan.");
  };

  const button = (
    <Button onClick={run} disabled={!connected || active || starting}>
      <Play aria-hidden="true" /> {starting ? "Starting…" : "Run scan"}
    </Button>
  );

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {active && (
          <span role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
            Scanning… started {hhmm(scan!.started_at ?? scan!.created_at)}
          </span>
        )}
        {!connected && !connQ.isPending ? (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} aria-label="Run scan — connect HubSpot first">{button}</span>
              </TooltipTrigger>
              <TooltipContent>Connect HubSpot first</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          button
        )}
      </div>
      {error && <p role="alert" className="text-sm text-sev-high-fg">{error}</p>}
    </div>
  );
}

/** Red banner when the most recent scan failed. */
export function ScanFailedBanner({ workspaceId }: { workspaceId: string }) {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const { data: scan } = useQuery(currentScanQuery(workspaceId));
  const [busy, setBusy] = useState(false);
  if (scan?.status !== "failed") return null;
  const retry = async () => {
    setBusy(true);
    await getSupabase().functions.invoke("scan-enqueue", { body: { workspace_id: workspaceId, type: "snapshot" } });
    setBusy(false);
    qc.invalidateQueries({ queryKey: ["current-scan", workspaceId] });
  };
  return (
    <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-sev-high-bg px-4 py-3 text-sm text-sev-high-fg">
      <p className="flex-1">Scan failed: {scan.error ?? "unknown error"}</p>
      {profile?.is_consultant && (
        <Button variant="outline" onClick={retry} disabled={busy}>{busy ? "Starting…" : "Try again"}</Button>
      )}
    </div>
  );
}
