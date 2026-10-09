// AgentProof: start a scan (consultant only). Queues one message per CRM object and kicks the runner.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { OBJECTS } from "../_shared/checks.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = ["snapshot", "audit", "monthly"] as const;
const STUCK_AFTER_MS = 30 * 60 * 1000;

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Not signed in" }, 401);
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData } = await asCaller.auth.getUser();
  if (!userData?.user) return json({ error: "Not signed in" }, 401);
  const callerId = userData.user.id;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: profile } = await admin.from("profiles").select("is_consultant").eq("id", callerId).maybeSingle();
  if (!profile?.is_consultant) return json({ error: "Only the consultant can run scans" }, 403);

  let body: { workspace_id?: unknown; type?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id : "";
  const type = (body.type ?? "snapshot") as (typeof TYPES)[number];
  if (!UUID_RE.test(workspaceId)) return json({ error: "Invalid workspace" }, 400);
  if (!TYPES.includes(type)) return json({ error: "Invalid scan type" }, 400);

  const { data: conn } = await admin.from("connection")
    .select("id, crm_type").eq("workspace_id", workspaceId).is("revoked_at", null).maybeSingle();
  if (!conn) return json({ error: "Connect the CRM before running a scan" }, 409);
  if (conn.crm_type !== "hubspot") return json({ error: "Only HubSpot scans are supported so far" }, 400);

  // One scan at a time per workspace; a scan stuck for 30 minutes is marked failed.
  const { data: running } = await admin.from("scan")
    .select("id, started_at").eq("workspace_id", workspaceId).in("status", ["queued", "running"]);
  for (const s of running ?? []) {
    if (s.started_at && Date.now() - new Date(s.started_at).getTime() > STUCK_AFTER_MS) {
      await admin.from("scan").update({ status: "failed", error: "Timed out", finished_at: new Date().toISOString() })
        .eq("id", s.id);
    } else {
      return json({ error: "A scan is already running for this workspace", scan_id: s.id }, 409);
    }
  }

  const { data: scan, error: scanErr } = await admin.from("scan").insert({
    workspace_id: workspaceId,
    type,
    status: "running",
    pending_objects: OBJECTS.length,
    started_at: new Date().toISOString(),
    created_by: callerId,
  }).select("id").single();
  if (scanErr || !scan) {
    console.error("scan-enqueue: scan insert failed", scanErr?.code);
    return json({ error: "Could not start the scan" }, 500);
  }

  for (const object of OBJECTS) {
    const { error } = await admin.rpc("queue_send", {
      p_msg: { scan_id: scan.id, workspace_id: workspaceId, connection_id: conn.id, object, after: null },
    });
    if (error) {
      console.error("scan-enqueue: queue_send failed", error.code);
      await admin.from("scan").update({ status: "failed", error: "Could not queue the scan" }).eq("id", scan.id);
      return json({ error: "Could not start the scan" }, 500);
    }
  }

  await admin.from("audit_log").insert({
    workspace_id: workspaceId, actor: "consultant", actor_user: callerId,
    action: "scan.started", details: { scan_id: scan.id, type },
  });

  // Kick the runner without waiting for the scan.
  EdgeRuntime.waitUntil(
    fetch(`${url}/functions/v1/scan-runner`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json", "x-region": "eu-central-1" },
      body: "{}",
    }).catch(() => console.error("scan-enqueue: runner kick failed")),
  );

  return json({ scan_id: scan.id });
});
