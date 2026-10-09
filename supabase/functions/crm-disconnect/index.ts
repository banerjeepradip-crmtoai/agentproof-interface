// AgentProof: disconnect the CRM, optionally delete all CRM-derived data and issue a deletion
// certificate. Caller: the consultant, or a client admin of the workspace.
// Body: { workspace_id, delete_data: boolean }. Never log or return tokens or CRM data.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { HUBSPOT_REVOKE_URL } from "../_shared/hubspot.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Deleted on "delete all data", in dependency order. check_result, scan_dup_key and change rows go
// with their parent (on delete cascade) and are counted separately first.
const RETAINED = [
  "Workspace record (client name, country, plan, DPA signature date): needed to document the contract.",
  "Audit log of actions (who did what and when; no CRM data): kept as evidence for GDPR accountability.",
  "Ended connection record (CRM type, portal ID, granted scopes, dates; no access key).",
  "This deletion certificate.",
];

async function revokeAtHubSpot(token: string): Promise<boolean> {
  const form = new URLSearchParams({
    client_id: Deno.env.get("HUBSPOT_CLIENT_ID")!,
    client_secret: Deno.env.get("HUBSPOT_CLIENT_SECRET")!,
    token,
    token_type_hint: "refresh_token",
  });
  try {
    const res = await fetch(HUBSPOT_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    if (res.ok) return true;
    // Fallback to the legacy endpoint if the dated one is not available.
    if (res.status === 404 || res.status === 405) {
      const legacy = await fetch(`https://api.hubapi.com/oauth/v1/refresh-tokens/${encodeURIComponent(token)}`, {
        method: "DELETE",
      });
      return legacy.ok || legacy.status === 404; // 404: already revoked / uninstalled
    }
    // 400 with an invalid/expired token means it no longer works anyway (e.g. app uninstalled).
    return res.status === 400 || res.status === 401;
  } catch {
    return false;
  }
}

async function countWhere(admin: SupabaseClient, table: string, column: string, value: string | string[]) {
  let q = admin.from(table).select("*", { count: "exact", head: true });
  q = Array.isArray(value) ? q.in(column, value) : q.eq(column, value);
  const { count, error } = await q;
  if (error) throw new Error(`count ${table} failed (${error.code})`);
  return count ?? 0;
}

async function deleteWhere(admin: SupabaseClient, table: string, column: string, value: string) {
  const { error } = await admin.from(table).delete().eq(column, value);
  if (error) throw new Error(`delete ${table} failed (${error.code})`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Not signed in" }, 401);
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData } = await asCaller.auth.getUser();
  if (!userData?.user) return json({ error: "Not signed in" }, 401);
  const callerId = userData.user.id;

  let body: { workspace_id?: unknown; delete_data?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id : "";
  const deleteData = body.delete_data === true;
  if (!UUID_RE.test(workspaceId)) return json({ error: "Invalid workspace" }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const [{ data: profile }, { data: member }] = await Promise.all([
    admin.from("profiles").select("is_consultant").eq("id", callerId).maybeSingle(),
    admin.from("workspace_member").select("role").eq("workspace_id", workspaceId).eq("user_id", callerId).maybeSingle(),
  ]);
  const role = profile?.is_consultant ? "consultant" : member?.role === "client_admin" ? "client_admin" : null;
  if (!role) return json({ error: "Only the consultant or the client admin can disconnect" }, 403);

  const { data: ws } = await admin.from("workspace").select("id, client_name, crm_type").eq("id", workspaceId).maybeSingle();
  if (!ws) return json({ error: "Workspace not found" }, 404);

  const { data: conn } = await admin.from("connection")
    .select("id, crm_type, portal_id").eq("workspace_id", workspaceId).is("revoked_at", null).maybeSingle();
  if (!conn && !deleteData) return json({ error: "There is no active CRM connection" }, 409);

  try {
    // 1. Stop running scans so the runner skips their queued pages.
    await admin.from("scan").update({ status: "failed", error: "Stopped: CRM disconnected", finished_at: new Date().toISOString() })
      .eq("workspace_id", workspaceId).in("status", ["queued", "running"]);

    // 2. Revoke CRM access and delete the stored key.
    let crmAccessRevoked = false;
    if (conn) {
      const { data: token } = await admin.rpc("read_crm_token", { p_connection_id: conn.id });
      crmAccessRevoked = token ? await revokeAtHubSpot(token as string) : true;
      const { error: delErr } = await admin.rpc("delete_crm_token", { p_connection_id: conn.id });
      if (delErr) throw new Error(`token deletion failed (${delErr.code})`);
      await admin.from("connection").update({ revoked_at: new Date().toISOString() }).eq("id", conn.id);
      await admin.from("audit_log").insert({
        workspace_id: workspaceId, actor: role === "consultant" ? "consultant" : "client", actor_user: callerId,
        action: "crm.disconnected", details: { crm: conn.crm_type, portal_id: conn.portal_id, revoked_at_crm: crmAccessRevoked },
      });
    }

    if (!deleteData) return json({ ok: true, crm_access_revoked: crmAccessRevoked });

    // 3. Delete all CRM-derived data (counted first, numbers only).
    const { data: scanRows } = await admin.from("scan").select("id").eq("workspace_id", workspaceId);
    const scanIds = (scanRows ?? []).map((s) => s.id as string);
    const { data: reportRows } = await admin.from("report").select("storage_path").eq("workspace_id", workspaceId);
    const files = (reportRows ?? []).map((r) => r.storage_path as string | null).filter((p): p is string => !!p);
    const { data: csRows } = await admin.from("change_set").select("id").eq("workspace_id", workspaceId);
    const csIds = (csRows ?? []).map((c) => c.id as string);

    const deleted: Record<string, number> = {
      scans: scanIds.length,
      check_results: scanIds.length ? await countWhere(admin, "check_result", "scan_id", scanIds) : 0,
      alerts: await countWhere(admin, "alert", "workspace_id", workspaceId),
      reports: reportRows?.length ?? 0,
      report_files: files.length,
      agent_test_runs: await countWhere(admin, "agent_test_run", "workspace_id", workspaceId),
      agent_tests: await countWhere(admin, "agent_test", "workspace_id", workspaceId),
      agents: await countWhere(admin, "agent", "workspace_id", workspaceId),
      change_sets: csIds.length,
      changes: csIds.length ? await countWhere(admin, "change", "change_set_id", csIds) : 0,
    };

    if (files.length) {
      const { error } = await admin.storage.from("reports").remove(files);
      if (error) throw new Error("report file deletion failed");
    }
    for (const t of ["alert", "report", "agent_test_run", "agent_test", "agent", "change", "change_set", "oauth_state"]) {
      await deleteWhere(admin, t, "workspace_id", workspaceId);
    }
    if (scanIds.length) {
      await admin.from("scan_dup_key").delete().in("scan_id", scanIds);
      await deleteWhere(admin, "scan", "workspace_id", workspaceId); // check_result cascades
    }
    await admin.from("workspace").update({ status: "closed", next_scan_at: null }).eq("id", workspaceId);

    // 4. Certificate + audit entry.
    const { data: cert, error: certErr } = await admin.from("deletion_certificate").insert({
      workspace_id: workspaceId,
      client_name: ws.client_name,
      crm_type: conn?.crm_type ?? ws.crm_type,
      portal_id: conn?.portal_id ?? null,
      requested_by: callerId,
      requested_role: role,
      crm_access_revoked: conn ? crmAccessRevoked : true,
      deleted,
      retained: RETAINED,
    }).select("id").single();
    if (certErr || !cert) throw new Error(`certificate failed (${certErr?.code})`);

    await admin.from("audit_log").insert({
      workspace_id: workspaceId, actor: role === "consultant" ? "consultant" : "client", actor_user: callerId,
      action: "data.deleted", details: { certificate_id: cert.id, ...deleted },
    });

    return json({ ok: true, crm_access_revoked: conn ? crmAccessRevoked : true, certificate_id: cert.id });
  } catch (e) {
    console.error("crm-disconnect failed", e instanceof Error ? e.message : "unknown");
    return json({ error: "Disconnect did not complete. It is safe to try again." }, 500);
  }
});
