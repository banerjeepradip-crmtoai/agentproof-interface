// AgentProof security check (Part D of the build guide). Runs from outside, like a real user.
// Part A: anonymous (public key only). Part B: signed in as a CLIENT user (not the consultant).
// Prints PASS/FAIL and counts only, never data values.
//
// Usage (PowerShell), from the project folder:
//   node tests/security/rls-check.mjs                      -> Part A only
//   node tests/security/rls-check.mjs --client             -> Part A + B (asks for the client's email/password)
// The password is read from the terminal and never printed or stored.

import readline from "node:readline";

const URL_ = "https://ldqctvxunctuafeklqhk.supabase.co";
const KEY = "sb_publishable_giBVSzc--aBBRsV-e1JCcg_SCC7cBqP"; // public key, already in the app

let pass = 0, fail = 0;
const result = (ok, name, info = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${info})` : ""}`);
};

async function call(method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(`${URL_}${path}`, {
    method,
    headers: {
      apikey: KEY,
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
}

const rows = (r) => (Array.isArray(r.data) ? r.data.length : null);
const denied = (r) => r.status >= 400 || (Array.isArray(r.data) && r.data.length === 0);

// One readline interface for all prompts. Lines are queued, so answers typed (or pasted) early
// are not lost. Typed characters are not echoed while `muted` is set (password).
let rl = null;
let muted = false;
const lines = [];
const waiters = [];
function ask(question, hidden = false) {
  if (!rl) {
    rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    rl._writeToOutput = (s) => { if (!muted) rl.output.write(s); };
    rl.on("line", (l) => (waiters.length ? waiters.shift()(l) : lines.push(l)));
  }
  process.stdout.write(question);
  muted = hidden && process.stdin.isTTY;
  return new Promise((resolve) => {
    const done = (l) => {
      if (muted) process.stdout.write("\n");
      muted = false;
      resolve(l.trim());
    };
    lines.length ? done(lines.shift()) : waiters.push(done);
  });
}

const TABLES = ["workspace", "workspace_member", "profiles", "connection", "oauth_state", "scan",
  "check_result", "scan_dup_key", "audit_log", "check_config", "change_set", "report", "deletion_certificate"];
const SERVICE_RPCS = {
  read_crm_token: { p_connection_id: "00000000-0000-0000-0000-000000000000" },
  store_crm_token: { p_connection_id: "00000000-0000-0000-0000-000000000000", p_refresh_token: "x" },
  delete_crm_token: { p_connection_id: "00000000-0000-0000-0000-000000000000" },
  queue_send: { p_msg: {} },
  queue_read: { p_qty: 1, p_vt: 0 },
  queue_archive: { p_msg_id: 0 },
  finalize_scan: { p_scan_id: "00000000-0000-0000-0000-000000000000" },
  complete_scan_object: { p_scan_id: "00000000-0000-0000-0000-000000000000" },
  accumulate_check: { p_scan_id: "00000000-0000-0000-0000-000000000000", p_check_id: "x", p_object: "x", p_affected: 0, p_total: 0 },
};
const FUNCTIONS = ["scan-enqueue", "scan-runner", "oauth-start", "invite-member", "crm-disconnect"];

// ---------------- Part A: anonymous ----------------
console.log("\n=== Part A: not signed in (public key only) ===");
for (const t of TABLES) {
  const r = await call("GET", `/rest/v1/${t}?select=*&limit=5`);
  // check_config is harmless reference data; everything else must be empty or refused.
  if (t === "check_config") result(true, `anon read ${t}`, `status ${r.status}, rows ${rows(r) ?? "-"} (reference data)`);
  else result(denied(r), `anon cannot read ${t}`, `status ${r.status}, rows ${rows(r) ?? "-"}`);
}
for (const [fn, args] of Object.entries(SERVICE_RPCS)) {
  const r = await call("POST", `/rest/v1/rpc/${fn}`, { body: args });
  result(r.status >= 400, `anon cannot call ${fn}()`, `status ${r.status}`);
}
{
  const r = await call("POST", "/rest/v1/workspace", { body: { client_name: "SECURITY TEST", crm_type: "hubspot" } });
  result(r.status >= 400, "anon cannot create a workspace", `status ${r.status}`);
}
for (const fn of FUNCTIONS) {
  const r = await call("POST", `/functions/v1/${fn}`, { body: {}, headers: { "x-region": "eu-central-1" } });
  result(r.status === 401 || r.status === 403, `anon cannot call function ${fn}`, `status ${r.status}`);
}
{
  // Read the public auth settings instead of attempting a sign-up (which would create a user if open).
  const r = await call("GET", "/auth/v1/settings");
  result(r.data?.disable_signup === true, "public sign-up is disabled (invite only)", `disable_signup = ${r.data?.disable_signup}`);
}

// ---------------- Part B: signed in as a client user ----------------
if (process.argv.includes("--client")) {
  console.log("\n=== Part B: signed in as a CLIENT user (not the consultant) ===");
  const email = await ask("Client user email: ");
  const password = await ask("Client user password (hidden): ", true);
  rl.close();
  const login = await call("POST", "/auth/v1/token?grant_type=password", { body: { email, password } });
  const token = login.data?.access_token;
  const uid = login.data?.user?.id;
  if (!token) {
    console.log(`Could not sign in (status ${login.status}). Check the email/password and try again.`);
    process.exit(1);
  }

  const me = await call("GET", `/rest/v1/profiles?select=id,is_consultant&id=eq.${uid}`, { token });
  if (me.data?.[0]?.is_consultant) {
    console.log("This user is the CONSULTANT. Part B must be run with a client user. Stopping.");
    process.exit(1);
  }

  const mem = await call("GET", `/rest/v1/workspace_member?select=workspace_id,role&user_id=eq.${uid}`, { token });
  const mine = new Set((mem.data ?? []).map((m) => m.workspace_id));
  const role = mem.data?.[0]?.role ?? "none";
  console.log(`(client is a member of ${mine.size} workspace(s), role: ${role})`);

  const ws = await call("GET", "/rest/v1/workspace?select=id", { token });
  const foreign = (ws.data ?? []).filter((w) => !mine.has(w.id)).length;
  result(ws.status === 200 && foreign === 0, "client sees only own workspace(s)", `visible ${rows(ws)}, foreign ${foreign}`);

  for (const t of ["scan", "check_result", "audit_log", "connection", "workspace_member"]) {
    const r = await call("GET", `/rest/v1/${t}?select=workspace_id&limit=1000`, { token });
    const foreignRows = (r.data ?? []).filter((x) => x.workspace_id && !mine.has(x.workspace_id)).length;
    result(r.status === 200 ? foreignRows === 0 : r.status >= 400, `client sees no other workspace's ${t}`, `status ${r.status}, rows ${rows(r) ?? "-"}, foreign ${foreignRows}`);
  }
  if (role !== "client_admin") {
    const r = await call("GET", "/rest/v1/connection?select=id", { token });
    result(denied(r), "client viewer cannot read connection details", `status ${r.status}, rows ${rows(r) ?? "-"}`);
  }
  const others = await call("GET", "/rest/v1/profiles?select=id", { token });
  result((others.data ?? []).every((p) => p.id === uid), "client cannot list other users' profiles", `rows ${rows(others) ?? "-"}`);

  for (const t of ["oauth_state", "scan_dup_key"]) {
    const r = await call("GET", `/rest/v1/${t}?select=*&limit=5`, { token });
    result(denied(r), `client cannot read ${t}`, `status ${r.status}, rows ${rows(r) ?? "-"}`);
  }
  for (const [fn, args] of Object.entries(SERVICE_RPCS)) {
    const r = await call("POST", `/rest/v1/rpc/${fn}`, { token, body: args });
    result(r.status >= 400, `client cannot call ${fn}()`, `status ${r.status}`);
  }

  // Privilege escalation: make myself consultant.
  const esc = await call("PATCH", `/rest/v1/profiles?id=eq.${uid}`, { token, body: { is_consultant: true }, headers: { Prefer: "return=representation" } });
  const after = await call("GET", `/rest/v1/profiles?select=is_consultant&id=eq.${uid}`, { token });
  result(after.data?.[0]?.is_consultant !== true, "client cannot make itself consultant", `update status ${esc.status}`);

  // Writes that only the consultant may do.
  const wsCreate = await call("POST", "/rest/v1/workspace", { token, body: { client_name: "SECURITY TEST", crm_type: "hubspot" }, headers: { Prefer: "return=representation" } });
  result(wsCreate.status >= 400, "client cannot create a workspace", `status ${wsCreate.status}`);
  const anyWs = [...mine][0];
  if (anyWs) {
    const upd = await call("PATCH", `/rest/v1/workspace?id=eq.${anyWs}`, { token, body: { store_sample_ids: false, dpa_signed_at: null }, headers: { Prefer: "return=representation" } });
    result(upd.status >= 400 || rows(upd) === 0, "client cannot change workspace settings/DPA", `status ${upd.status}, rows ${rows(upd) ?? "-"}`);
    const addMe = await call("POST", "/rest/v1/workspace_member", { token, body: { workspace_id: anyWs, user_id: uid, role: "client_admin" } });
    result(addMe.status >= 400, "client cannot promote itself to client admin", `status ${addMe.status}`);
    const conn = await call("POST", "/rest/v1/connection", { token, body: { workspace_id: anyWs, crm_type: "hubspot" } });
    result(conn.status >= 400, "client cannot insert a CRM connection directly", `status ${conn.status}`);
    const cert = await call("POST", "/rest/v1/deletion_certificate", { token, body: { workspace_id: anyWs, client_name: "FORGED", crm_type: "hubspot", requested_role: "client_admin", crm_access_revoked: true } });
    result(cert.status >= 400, "client cannot forge a deletion certificate", `status ${cert.status}`);
  }

  // Edge Functions with a client token.
  const scanTry = await call("POST", "/functions/v1/scan-enqueue", { token, body: { workspace_id: anyWs ?? "00000000-0000-0000-0000-000000000000" }, headers: { "x-region": "eu-central-1" } });
  result(scanTry.status === 403, "client cannot start a scan", `status ${scanTry.status}`);
  const inv = await call("POST", "/functions/v1/invite-member", { token, body: { workspace_id: anyWs, email: "x@example.com", role: "client_admin" }, headers: { "x-region": "eu-central-1" } });
  result(inv.status === 403, "client cannot invite users", `status ${inv.status}`);
  const runner = await call("POST", "/functions/v1/scan-runner", { token, body: {}, headers: { "x-region": "eu-central-1" } });
  result(runner.status === 403, "client cannot run the scan runner", `status ${runner.status}`);
  if (role !== "client_admin") {
    const dc = await call("POST", "/functions/v1/crm-disconnect", { token, body: { workspace_id: anyWs, delete_data: false }, headers: { "x-region": "eu-central-1" } });
    result(dc.status === 403, "client viewer cannot disconnect or delete data", `status ${dc.status}`);
  }
  if (role !== "client_admin") {
    const os = await call("POST", "/functions/v1/oauth-start", { token, body: { workspace_id: anyWs }, headers: { "x-region": "eu-central-1" } });
    result(os.status === 403, "client viewer cannot connect a CRM", `status ${os.status}`);
  }

  await call("POST", "/auth/v1/logout", { token });
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
