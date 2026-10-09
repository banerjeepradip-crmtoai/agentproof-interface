// AgentProof: HubSpot OAuth redirect target (verify_jwt = false: HubSpot redirects the browser here).
// Exchanges the code, stores the refresh token in Vault, records the connection, redirects to the app.
// Never log or return tokens, codes or CRM data.
import { createClient } from "npm:@supabase/supabase-js@2";
import { HUBSPOT_INTROSPECT_URL, HUBSPOT_SCOPES, HUBSPOT_TOKEN_URL, redirectUri } from "../_shared/hubspot.ts";

const STATE_MAX_AGE_MS = 60 * 60 * 1000;

function back(appUrl: string, path: string, params: Record<string, string>) {
  const target = new URL(path, appUrl);
  for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
  return new Response(null, { status: 302, headers: { Location: target.toString() } });
}

Deno.serve(async (req) => {
  const appUrl = Deno.env.get("APP_URL") ?? "";
  const reqUrl = new URL(req.url);
  const code = reqUrl.searchParams.get("code");
  const state = reqUrl.searchParams.get("state");
  const denied = reqUrl.searchParams.get("error");

  if (!appUrl) return new Response("APP_URL is not configured", { status: 500 });
  if (!state) return back(appUrl, "/", { connect_error: "invalid" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // One-time state: read and delete.
  const { data: st } = await admin.from("oauth_state")
    .select("workspace_id, crm_type, access_mode, created_by, created_at")
    .eq("state", state).maybeSingle();
  if (!st) return back(appUrl, "/", { connect_error: "invalid" });
  await admin.from("oauth_state").delete().eq("state", state);

  // Send consultants back to their workspace page, clients to their portal.
  const { data: starter } = await admin.from("profiles")
    .select("is_consultant").eq("id", st.created_by).maybeSingle();
  const path = starter?.is_consultant ? `/w/${st.workspace_id}` : `/portal/${st.workspace_id}/connection`;

  if (Date.now() - new Date(st.created_at).getTime() > STATE_MAX_AGE_MS) {
    return back(appUrl, path, { connect_error: "expired" });
  }
  if (denied || !code) return back(appUrl, path, { connect_error: "denied" });

  const clientId = Deno.env.get("HUBSPOT_CLIENT_ID")!;
  const clientSecret = Deno.env.get("HUBSPOT_CLIENT_SECRET")!;

  // Exchange the code (v3: credentials in the form body).
  const tokenRes = await fetch(HUBSPOT_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri(),
      code,
    }),
  });
  if (!tokenRes.ok) {
    console.error("oauth-callback: token exchange failed", tokenRes.status);
    return back(appUrl, path, { connect_error: "exchange_failed" });
  }
  const tokens = await tokenRes.json() as { refresh_token?: string; hub_id?: number };
  const refreshToken = tokens.refresh_token;
  if (!refreshToken) return back(appUrl, path, { connect_error: "exchange_failed" });

  // Portal ID and granted scopes from introspection; fall back to the token response / requested scopes.
  let hubId = tokens.hub_id != null ? String(tokens.hub_id) : null;
  let scopes = HUBSPOT_SCOPES;
  const intro = await fetch(HUBSPOT_INTROSPECT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      token: refreshToken,
      token_type_hint: "refresh_token",
    }),
  });
  if (intro.ok) {
    const info = await intro.json() as { hub_id?: number; scopes?: string[] };
    if (info.hub_id != null) hubId = String(info.hub_id);
    if (Array.isArray(info.scopes) && info.scopes.length) scopes = info.scopes;
  } else {
    console.error("oauth-callback: introspection failed", intro.status);
  }
  if (!hubId) return back(appUrl, path, { connect_error: "exchange_failed" });

  // Reconnect: retire the previous active connection and its token.
  const { data: old } = await admin.from("connection")
    .select("id").eq("workspace_id", st.workspace_id).is("revoked_at", null).maybeSingle();
  if (old) {
    await admin.rpc("delete_crm_token", { p_connection_id: old.id });
    await admin.from("connection").update({ revoked_at: new Date().toISOString() }).eq("id", old.id);
  }

  const { data: conn, error: connErr } = await admin.from("connection").insert({
    workspace_id: st.workspace_id,
    crm_type: "hubspot",
    portal_id: hubId,
    scopes,
    access_mode: st.access_mode,
  }).select("id").single();
  if (connErr || !conn) {
    const dpa = connErr?.message?.includes("DPA not signed");
    console.error("oauth-callback: connection insert failed", connErr?.code);
    return back(appUrl, path, { connect_error: dpa ? "dpa" : "failed" });
  }

  const { error: vaultErr } = await admin.rpc("store_crm_token", {
    p_connection_id: conn.id,
    p_refresh_token: refreshToken,
  });
  if (vaultErr) {
    console.error("oauth-callback: token storage failed", vaultErr.code);
    await admin.from("connection").delete().eq("id", conn.id);
    return back(appUrl, path, { connect_error: "failed" });
  }

  await admin.from("audit_log").insert({
    workspace_id: st.workspace_id,
    actor: starter?.is_consultant ? "consultant" : "client",
    actor_user: st.created_by,
    action: old ? "crm.reconnected" : "crm.connected",
    details: { crm: "hubspot", portal_id: hubId, access_mode: st.access_mode },
  });

  return back(appUrl, path, { connected: "1" });
});
