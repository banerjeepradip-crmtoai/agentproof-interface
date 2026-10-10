import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { getSupabase } from "@/integrations/supabase/client";
import { invokeFn } from "@/integrations/supabase/invoke";
import { formatDate } from "@/lib/workspaces";

type Mode = "disconnect" | "delete";

async function functionError(error: unknown, fallback: string) {
  const ctx = (error as { context?: unknown })?.context;
  if (ctx instanceof Response) {
    try {
      const body = (await ctx.json()) as { error?: string };
      if (body?.error) return body.error;
    } catch {
      /* ignore */
    }
  }
  return fallback;
}

/**
 * Disconnect the CRM (and optionally delete all CRM-derived data, which issues a deletion
 * certificate). Shown to the consultant and client admins only — the caller decides.
 */
export function DisconnectSection({
  workspaceId,
  clientName,
  connected,
  closed,
}: {
  workspaceId: string;
  clientName: string;
  connected: boolean;
  closed: boolean;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(connected ? "disconnect" : "delete");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const certsQ = useQuery({
    queryKey: ["deletion-certificates", workspaceId],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("deletion_certificate")
        .select("id, issued_at")
        .eq("workspace_id", workspaceId)
        .order("issued_at", { ascending: false });
      if (error) throw new Error("Could not load deletion certificates.");
      return data;
    },
  });

  const confirmOk = mode === "disconnect" || typed.trim() === clientName.trim();

  const run = async () => {
    setBusy(true);
    setError(null);
    const { data, error: fnError } = await invokeFn<{ ok?: boolean; error?: string; certificate_id?: string; crm_access_revoked?: boolean }>(
      "crm-disconnect",
      { workspace_id: workspaceId, delete_data: mode === "delete" },
    );
    setBusy(false);
    if (fnError || !data?.ok) {
      setError(fnError ? await functionError(fnError, "Disconnect failed. Please try again.") : data?.error ?? "Disconnect failed.");
      return;
    }
    setOpen(false);
    setTyped("");
    await qc.invalidateQueries();
    if (data.crm_access_revoked === false) {
      toast.warning("Disconnected in AgentProof. HubSpot did not confirm the revocation — also remove AgentProof in HubSpot under Settings → Integrations → Connected apps.");
    } else {
      toast.success(mode === "delete" ? "Disconnected and data deleted" : "HubSpot disconnected", {
        description: "To remove AgentProof from HubSpot's app list too, uninstall it in HubSpot under Settings → Integrations → Connected apps.",
      });
    }
    if (data.certificate_id) navigate({ to: "/certificate/$certificateId", params: { certificateId: data.certificate_id } });
  };

  const showButton = connected || !closed;

  return (
    <section className="mt-6 border-t border-border pt-4" aria-labelledby="disconnect-h">
      <h3 id="disconnect-h" className="text-sm font-semibold">End access</h3>
      {showButton && (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            {connected
              ? "Stop AgentProof's access to HubSpot. You can also delete all data AgentProof holds for this workspace."
              : "HubSpot is not connected. You can still delete all data AgentProof holds for this workspace."}
          </p>
          <Button
            variant="outline"
            className="mt-3 border-sev-high-fg/40 text-sev-high-fg hover:bg-sev-high-bg"
            onClick={() => { setMode(connected ? "disconnect" : "delete"); setOpen(true); }}
          >
            {connected ? "Disconnect…" : "Delete all data…"}
          </Button>
        </>
      )}
      {closed && !connected && <p className="mt-1 text-sm text-muted-foreground">This workspace is closed.</p>}

      {certsQ.data && certsQ.data.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {certsQ.data.map((c) => (
            <li key={c.id}>
              <Link to="/certificate/$certificateId" params={{ certificateId: c.id }} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
                Deletion certificate · <span className="ml-1 font-mono">{formatDate(c.issued_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{connected ? "Disconnect HubSpot" : "Delete all data"}</DialogTitle>
            <DialogDescription>Choose what should happen. This cannot be undone.</DialogDescription>
          </DialogHeader>

          {connected ? (
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as Mode)} className="space-y-3">
              <label htmlFor="m-disconnect" className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3">
                <RadioGroupItem id="m-disconnect" value="disconnect" className="mt-1" />
                <span>
                  <span className="block font-medium">Disconnect only</span>
                  <span className="block text-sm text-muted-foreground">
                    AgentProof's HubSpot access is revoked and the access key deleted. Scores and reports stay until you delete them.
                  </span>
                </span>
              </label>
              <label htmlFor="m-delete" className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3">
                <RadioGroupItem id="m-delete" value="delete" className="mt-1" />
                <span>
                  <span className="block font-medium">Disconnect and delete all data</span>
                  <span className="block text-sm text-muted-foreground">
                    Also deletes all scans, results, reports and change records, closes the workspace and issues a deletion certificate.
                  </span>
                </span>
              </label>
            </RadioGroup>
          ) : (
            <p className="text-sm">
              Deletes all scans, results, reports and change records, closes the workspace and issues a deletion certificate.
            </p>
          )}

          {mode === "delete" && (
            <div className="space-y-2">
              <Label htmlFor="confirm-name">To confirm, type the workspace name exactly as shown:</Label>
              <p className="rounded-md bg-muted px-3 py-2 font-mono text-sm" aria-hidden="true">{clientName}</p>
              <Input
                id="confirm-name"
                className="h-11"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={clientName}
                autoComplete="off"
                aria-describedby="confirm-name-hint"
              />
              {typed && !confirmOk && (
                <p id="confirm-name-hint" className="text-xs text-sev-high-fg">The name doesn't match yet.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Kept: the workspace record, DPA date, audit log and the certificate (contract and GDPR records). Deleted data may
                remain in encrypted database backups until they expire.
              </p>
            </div>
          )}

          {error && <p role="alert" className="rounded-lg bg-sev-high-bg px-3 py-2 text-sm text-sev-high-fg">{error}</p>}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button
              onClick={run}
              disabled={busy || !confirmOk}
              className="bg-sev-high-fg text-white hover:bg-sev-high-fg/90"
            >
              {busy ? "Working…" : mode === "delete" ? "Disconnect and delete" : "Disconnect"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
