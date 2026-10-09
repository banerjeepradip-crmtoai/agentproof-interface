// AgentProof: process queued scan pages. Callable with the service-role key only.
// Each message = one page of one CRM object. Records are dropped after each page; never logged.
import { createClient } from "npm:@supabase/supabase-js@2";
import { json } from "../_shared/cors.ts";
import { type CheckConfig, type CrmObject, OBJECTS, PROPERTIES, runChecks } from "../_shared/checks.ts";
import { CrmError, HubSpotConnector, RateLimited } from "../_shared/crm.ts";

const TIME_BUDGET_MS = 100_000;
const VISIBILITY_TIMEOUT_S = 120;

type Msg = { scan_id: string; workspace_id: string; connection_id: string; object: CrmObject; after: string | null };

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

Deno.serve(async (req) => {
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (req.headers.get("Authorization") !== `Bearer ${serviceKey}`) return json({ error: "Forbidden" }, 403);

  // CRM data is only processed in the EU (Frankfurt). Callers send x-region: eu-central-1.
  const region = Deno.env.get("SB_REGION");
  if (region && region !== "eu-central-1") {
    console.error("scan-runner: refused to run outside eu-central-1", region);
    return json({ error: "Wrong region" }, 409);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const started = Date.now();

  const { data: cfgRows, error: cfgErr } = await admin.from("check_config").select("check_id, enabled, params");
  if (cfgErr) return json({ error: "Could not load check config" }, 500);
  const configs = new Map<string, CheckConfig>((cfgRows ?? []).map((c) => [c.check_id, c as CheckConfig]));

  const connectors = new Map<string, HubSpotConnector>();
  const failedScans = new Set<string>();
  let processed = 0;

  while (Date.now() - started < TIME_BUDGET_MS) {
    const { data: batch, error: readErr } = await admin.rpc("queue_read", { p_qty: 1, p_vt: VISIBILITY_TIMEOUT_S });
    if (readErr) {
      console.error("scan-runner: queue_read failed", readErr.code);
      break;
    }
    if (!batch || batch.length === 0) break;
    const { msg_id, message } = batch[0] as { msg_id: number; message: Msg };
    const m = message;

    // Skip messages of scans that already failed or no longer exist.
    if (failedScans.has(m.scan_id)) {
      await admin.rpc("queue_archive", { p_msg_id: msg_id });
      continue;
    }
    const { data: scan } = await admin.from("scan").select("status").eq("id", m.scan_id).maybeSingle();
    if (!scan || scan.status !== "running" || !OBJECTS.includes(m.object)) {
      await admin.rpc("queue_archive", { p_msg_id: msg_id });
      continue;
    }

    try {
      let connector = connectors.get(m.connection_id);
      if (!connector) {
        connector = new HubSpotConnector(admin, m.connection_id);
        connectors.set(m.connection_id, connector);
      }

      let page = await connector.listObjects(m.object, PROPERTIES[m.object], m.after);
      const { results, dupKeys } = await runChecks(m.object, page.records, configs);
      const nextAfter = page.nextAfter;
      page = { records: [] }; // drop CRM data as soon as the checks have run

      if (dupKeys.length) {
        const { error } = await admin.from("scan_dup_key").upsert(
          dupKeys.map((k) => ({ scan_id: m.scan_id, object: m.object, ...k })),
          { onConflict: "scan_id,object,key_type,record_id", ignoreDuplicates: true },
        );
        if (error) throw new CrmError(`Could not save match keys (${error.code})`);
      }
      for (const r of results) {
        const { error } = await admin.rpc("accumulate_check", {
          p_scan_id: m.scan_id, p_check_id: r.check_id, p_object: m.object,
          p_affected: r.affected, p_total: r.total, p_sample_ids: r.sampleIds, p_details: r.details,
        });
        if (error) throw new CrmError(`Could not save results (${error.code})`);
      }

      if (nextAfter) {
        await admin.rpc("queue_send", { p_msg: { ...m, after: nextAfter } });
      } else {
        const { error } = await admin.rpc("complete_scan_object", { p_scan_id: m.scan_id });
        if (error) throw new CrmError(`Could not finalise the scan (${error.code})`);
      }
      await admin.rpc("queue_archive", { p_msg_id: msg_id });
      processed++;
    } catch (e) {
      if (e instanceof RateLimited) {
        await admin.rpc("queue_send", { p_msg: m, p_delay: e.retryAfterSeconds });
        await admin.rpc("queue_archive", { p_msg_id: msg_id });
        continue;
      }
      const reason = e instanceof CrmError ? e.message : "Unexpected error while scanning";
      console.error("scan-runner: scan failed", m.object, reason);
      failedScans.add(m.scan_id);
      await admin.from("scan").update({ status: "failed", error: reason, finished_at: new Date().toISOString() })
        .eq("id", m.scan_id);
      await admin.from("scan_dup_key").delete().eq("scan_id", m.scan_id);
      await admin.from("audit_log").insert({
        workspace_id: m.workspace_id, actor: "system", action: "scan.failed",
        details: { scan_id: m.scan_id, object: m.object },
      });
      await admin.rpc("queue_archive", { p_msg_id: msg_id });
    }
  }

  // Out of time with work left (or delayed rate-limit messages): run again.
  const { data: more } = await admin.rpc("queue_read", { p_qty: 1, p_vt: 0 });
  if (more && more.length > 0) {
    EdgeRuntime.waitUntil(
      new Promise((r) => setTimeout(r, Date.now() - started < TIME_BUDGET_MS ? 5000 : 0)).then(() =>
        fetch(`${url}/functions/v1/scan-runner`, {
          method: "POST",
          headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json", "x-region": "eu-central-1" },
          body: "{}",
        })
      ).catch(() => console.error("scan-runner: re-kick failed")),
    );
  }

  return json({ processed });
});
