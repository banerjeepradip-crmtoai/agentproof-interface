// AgentProof: start "Connect HubSpot" for a workspace.
// Caller: the consultant, or a client admin of that workspace. Returns the HubSpot authorize URL.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { HUBSPOT_AUTHORIZE_URL, HUBSPOT_SCOPES, redirectUri } from "../_shared/hubspot.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function randomState() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const clientId = Deno.env.get("HUBSPOT_CLIENT_ID");
  if (!clientId) return json({ error: "HubSpot is not configured" }, 500);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Not signed in" }, 401);
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData } = await asCaller.auth.getUser();
  if (!userData?.user) return json({ error: "Not signed in" }, 401);
  const callerId = userData.user.id;

  let body: { workspace_id?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id : "";
  if (!UUID_RE.test(workspaceId)) return json({ error: "Invalid workspace" }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Consultant, or client admin of this workspace.
  const [{ data: profile }, { data: member }] = await Promise.all([
    admin.from("profiles").select("is_consultant").eq("id", callerId).maybeSingle(),
    admin.from("workspace_member").select("role")
      .eq("workspace_id", workspaceId).eq("user_id", callerId).maybeSingle(),
  ]);
  if (!profile?.is_consultant && member?.role !== "client_admin") {
    return json({ error: "Only the consultant or the client admin can connect the CRM" }, 403);
  }

  const { data: ws } = await admin.from("workspace")
    .select("id, crm_type, dpa_signed_at").eq("id", workspaceId).maybeSingle();
  if (!ws) return json({ error: "Workspace not found" }, 404);
  if (ws.crm_type !== "hubspot") return json({ error: "This workspace is not a HubSpot workspace" }, 400);
  if (!ws.dpa_signed_at) {
    return json({ error: "The data processing agreement (DPA) must be signed before connecting the CRM" }, 409);
  }

  const state = randomState();
  const { error: stateErr } = await admin.from("oauth_state").insert({
    state,
    workspace_id: workspaceId,
    crm_type: "hubspot",
    access_mode: "read",
    created_by: callerId,
  });
  if (stateErr) {
    console.error("oauth-start: state insert failed", stateErr.code);
    return json({ error: "Could not start the connection" }, 500);
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    scope: HUBSPOT_SCOPES.join(" "),
    state,
  });
  return json({ url: `${HUBSPOT_AUTHORIZE_URL}?${params.toString()}` });
});
