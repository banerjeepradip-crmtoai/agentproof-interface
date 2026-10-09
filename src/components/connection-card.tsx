import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/agentproof";
import { DisconnectSection } from "@/components/disconnect-section";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getSupabase } from "@/integrations/supabase/client";
import { invokeFn } from "@/integrations/supabase/invoke";
import { useAuth } from "@/lib/auth";
import { crmLabel, formatDate, workspaceQuery } from "@/lib/workspaces";

const ERRORS: Record<string, string> = {
  denied: "You cancelled the connection in HubSpot.",
  expired: "The connection request expired. Please try again.",
  dpa: "The DPA must be signed before connecting.",
};
export const connectErrorMessage = (code: string) => ERRORS[code] ?? "HubSpot connection failed. Please try again.";

/** Reads ?connected / ?connect_error once, shows feedback, then strips them from the URL. */
function useConnectResult() {
  const navigate = useNavigate();
  const { pathname, searchStr } = useRouterState({ select: (s) => ({ pathname: s.location.pathname, searchStr: s.location.searchStr }) });
  const [banner, setBanner] = useState<string | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(searchStr);
    const ok = p.get("connected");
    const err = p.get("connect_error");
    if (!ok && !err) return;
    if (ok) toast.success("HubSpot connected");
    if (err) setBanner(connectErrorMessage(err));
    p.delete("connected");
    p.delete("connect_error");
    const rest = p.toString();
    navigate({ href: pathname + (rest ? `?${rest}` : ""), replace: true });
  }, [searchStr, pathname, navigate]);
  return { banner, clear: () => setBanner(null) };
}

function useCanManage(workspaceId: string) {
  const { user, profile } = useAuth();
  const isConsultant = !!profile?.is_consultant;
  const q = useQuery({
    queryKey: ["my-role", user?.id, workspaceId],
    enabled: !!user && !isConsultant,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("workspace_member")
        .select("role")
        .eq("user_id", user!.id)
        .eq("workspace_id", workspaceId)
        .maybeSingle();
      return data?.role ?? null;
    },
  });
  if (isConsultant) return { canManage: true, loading: false };
  return { canManage: q.data === "client_admin", loading: q.isPending };
}

export function ConnectionCard({ workspaceId }: { workspaceId: string }) {
  const { banner, clear } = useConnectResult();
  const { canManage, loading: roleLoading } = useCanManage(workspaceId);
  const { data: ws } = useQuery(workspaceQuery(workspaceId));
  const connQ = useQuery({
    queryKey: ["connection", workspaceId],
    enabled: canManage,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("connection")
        .select("id, crm_type, portal_id, connected_at")
        .eq("workspace_id", workspaceId)
        .is("revoked_at", null)
        .order("connected_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error("Could not load the connection.");
      return data;
    },
  });
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const dpaSigned = !!ws?.dpa_signed_at;
  const closed = ws?.status === "closed";
  const conn = connQ.data;

  const start = async () => {
    setStarting(true);
    setStartError(null);
    const { data, error } = await invokeFn("oauth-start", { workspace_id: workspaceId });
    let msg: string | null = null;
    if (error) {
      const ctx = (error as { context?: unknown }).context;
      if (ctx instanceof Response) {
        try { msg = ((await ctx.json()) as { error?: string }).error ?? null; } catch { /* ignore */ }
      }
      msg = msg ?? "Could not start the HubSpot connection.";
    } else if (data?.error) {
      msg = String(data.error);
    } else if (typeof data?.url === "string" && data.url.startsWith("https://")) {
      window.location.href = data.url;
      return;
    } else {
      msg = "Could not start the HubSpot connection.";
    }
    setStarting(false);
    setOpen(false);
    setStartError(msg);
  };

  const error = banner ?? startError;

  return (
    <Panel>
      <h2 className="font-semibold">Connection</h2>
      {error && (
        <div role="alert" className="mt-3 flex items-start gap-3 rounded-lg bg-sev-high-bg px-3 py-2 text-sm text-sev-high-fg">
          <p className="flex-1">{error}</p>
          <button type="button" className="min-h-11 px-2 font-medium underline" onClick={() => { clear(); setStartError(null); }}>
            Dismiss
          </button>
        </div>
      )}

      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        <div><dt className="text-sm text-muted-foreground">CRM</dt><dd className="mt-1 font-medium">{ws ? crmLabel(ws.crm_type) : "—"}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Data region</dt><dd className="mt-1 font-mono">{ws?.data_region ?? "—"}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Access</dt><dd className="mt-1 font-medium">Read-only</dd></div>
        <div>
          <dt className="text-sm text-muted-foreground">DPA signed</dt>
          <dd className="mt-1">
            {dpaSigned ? <span className="font-mono">{formatDate(ws!.dpa_signed_at)}</span> : (
              <span className="inline-flex rounded-full bg-sev-high-bg px-2.5 py-0.5 text-xs font-semibold text-sev-high-fg">DPA not signed</span>
            )}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-sm text-muted-foreground">Status</dt>
          <dd className="mt-1 font-medium">
            {roleLoading ? "—" : !canManage ? (
              <span className="font-normal text-muted-foreground">Ask your admin to manage the connection.</span>
            ) : connQ.isPending ? "—" : connQ.error ? (
              <span className="text-destructive">{connQ.error.message}</span>
            ) : conn ? (
              <>Connected — HubSpot portal <span className="font-mono">{conn.portal_id ?? "—"}</span> since <span className="font-mono">{formatDate(conn.connected_at)}</span></>
            ) : "Not connected"}
          </dd>
        </div>
      </dl>

      <p className="mt-4 text-sm text-muted-foreground">
        What we store: scores, counts, record IDs and a change log. Never full CRM records. Hosted in the EU.
      </p>

      {canManage && (
        <div className="mt-4">
          <Button onClick={() => setOpen(true)} disabled={!dpaSigned || closed} aria-describedby={!dpaSigned || closed ? "dpa-hint" : undefined}>
            {conn ? "Reconnect" : "Connect HubSpot"}
          </Button>
          {closed ? (
            <p id="dpa-hint" className="mt-2 text-sm text-muted-foreground">This workspace is closed. Reopen it in Settings (status: active) before connecting again.</p>
          ) : !dpaSigned && <p id="dpa-hint" className="mt-2 text-sm text-muted-foreground">The DPA must be signed before HubSpot can be connected.</p>}
        </div>
      )}

      {canManage && ws && !connQ.isPending && !connQ.error && (
        <DisconnectSection workspaceId={workspaceId} clientName={ws.client_name} connected={!!conn} closed={closed} />
      )}

      <Dialog open={open} onOpenChange={(o) => !starting && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect HubSpot</DialogTitle>
            <DialogDescription>AgentProof will ask HubSpot for permission to read:</DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Contacts, companies, deals and tickets — read only</li>
            <li>Record owners (users) — read only</li>
            <li>Property definitions for contacts, companies and deals — read only</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            AgentProof cannot change or delete anything in your HubSpot. You can disconnect at any time in HubSpot under
            Settings → Integrations → Connected apps.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={starting}>Cancel</Button>
            <Button onClick={start} disabled={starting}>{starting ? "Opening HubSpot…" : "Continue to HubSpot"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
