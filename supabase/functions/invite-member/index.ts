// AgentProof: invite a client user to a workspace (consultant only).
// Never log or return emails or tokens.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ROLES = ["client_admin", "client_viewer"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const appUrl = Deno.env.get("APP_URL");

  // 1. Caller must be a signed-in consultant.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Not signed in" }, 401);

  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userErr } = await asCaller.auth.getUser();
  if (userErr || !userData.user) return json({ error: "Not signed in" }, 401);
  const callerId = userData.user.id;

  const { data: profile } = await asCaller
    .from("profiles")
    .select("is_consultant")
    .eq("id", callerId)
    .maybeSingle();
  if (!profile?.is_consultant) return json({ error: "Only the consultant can invite users" }, 403);

  // 2. Validate input.
  let body: { workspace_id?: unknown; email?: unknown; role?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body.role as (typeof ROLES)[number];
  if (!UUID_RE.test(workspaceId)) return json({ error: "Invalid workspace" }, 400);
  if (!EMAIL_RE.test(email)) return json({ error: "Invalid email address" }, 400);
  if (!ROLES.includes(role)) return json({ error: "Invalid role" }, 400);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: ws } = await admin.from("workspace").select("id").eq("id", workspaceId).maybeSingle();
  if (!ws) return json({ error: "Workspace not found" }, 404);

  // 3. Invite, or reuse the existing account.
  let userId: string | null = null;
  const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: appUrl ? `${appUrl}/set-password?invited=1` : undefined,
  });
  if (invited?.user) {
    userId = invited.user.id;
  } else {
    // Already registered: look the user up without sending an email.
    const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (linkErr || !link?.user) {
      console.error("invite-member: invite failed", inviteErr?.status ?? "", inviteErr?.code ?? "");
      return json({ error: "Could not send the invite" }, 502);
    }
    userId = link.user.id;
  }

  // 4. Membership + audit log.
  const { error: memberErr } = await admin
    .from("workspace_member")
    .upsert({ workspace_id: workspaceId, user_id: userId, role }, { onConflict: "workspace_id,user_id" });
  if (memberErr) {
    console.error("invite-member: membership failed", memberErr.code);
    return json({ error: "Could not add the user to the workspace" }, 500);
  }

  const { error: auditErr } = await admin.from("audit_log").insert({
    workspace_id: workspaceId,
    actor: "consultant",
    actor_user: callerId,
    action: "member.invited",
    details: { role, user_id: userId },
  });
  if (auditErr) console.error("invite-member: audit log failed", auditErr.code);

  return json({ ok: true, user_id: userId, existing_user: !invited?.user });
});
