import { queryOptions } from "@tanstack/react-query";
import { getSupabase } from "@/integrations/supabase/client";
import type { Enums, Json, Tables } from "@/lib/database.types";

export type WorkspaceRow = Pick<
  Tables<"workspace">,
  "id" | "client_name" | "country" | "crm_type" | "data_region" | "plan" | "status" | "dpa_signed_at" | "next_scan_at"
>;

export const PLANS: Enums<"workspace_plan">[] = ["snapshot", "audit", "sprint", "monitoring"];
export const STATUSES: Enums<"workspace_status">[] = ["active", "paused", "closed"];
export const ROLE_LABEL: Record<Enums<"member_role">, string> = {
  client_admin: "Client admin",
  client_viewer: "Client viewer",
};

// Client-side only: use inside auth-guarded components.
export const workspacesQuery = queryOptions({
  queryKey: ["workspaces"],
  queryFn: async (): Promise<WorkspaceRow[]> => {
    const { data, error } = await getSupabase()
      .from("workspace")
      .select("id, client_name, country, crm_type, data_region, plan, status, dpa_signed_at, next_scan_at")
      .order("client_name");
    if (error) throw new Error("Could not load workspaces.");
    return data ?? [];
  },
});

/** Latest finished scan score per workspace id. */
export const latestScoresQuery = queryOptions({
  queryKey: ["latest-scores"],
  queryFn: async (): Promise<Record<string, number | null>> => {
    const { data, error } = await getSupabase()
      .from("scan")
      .select("workspace_id, overall_score, finished_at, created_at")
      .eq("status", "done")
      .order("finished_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error("Could not load scores.");
    const out: Record<string, number | null> = {};
    for (const s of data ?? []) if (!(s.workspace_id in out)) out[s.workspace_id] = s.overall_score;
    return out;
  },
});

export const workspaceQuery = (id: string) =>
  queryOptions({
    queryKey: ["workspace", id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("workspace")
        .select("id, client_name, country, crm_type, data_region, plan, status, dpa_signed_at, next_scan_at, store_sample_ids, sample_id_retention_days")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error("Could not load workspace.");
      return data;
    },
  });

export interface MemberRow {
  user_id: string;
  role: Enums<"member_role">;
  full_name: string | null;
}

export const membersQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["members", workspaceId],
    queryFn: async (): Promise<MemberRow[]> => {
      const sb = getSupabase();
      const { data, error } = await sb
        .from("workspace_member")
        .select("user_id, role")
        .eq("workspace_id", workspaceId)
        .order("created_at");
      if (error) throw new Error("Could not load members.");
      const ids = (data ?? []).map((m) => m.user_id);
      const names: Record<string, string | null> = {};
      if (ids.length) {
        const { data: profs } = await sb.from("profiles").select("id, full_name").in("id", ids);
        for (const p of profs ?? []) names[p.id] = p.full_name;
      }
      return (data ?? []).map((m) => ({ ...m, full_name: names[m.user_id] ?? null }));
    },
  });

export const crmLabel = (t: Tables<"workspace">["crm_type"]) => (t === "hubspot" ? "HubSpot" : "Zoho");
export const formatDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");
/** Local yyyy-MM-dd HH:mm. */
export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** A picked calendar date → ISO timestamp at 00:00 UTC of that same calendar day. */
export function dateToUtcMidnightIso(d: Date): string {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString();
}

/** Stored timestamp → local Date showing the same UTC calendar day. */
export function utcIsoToLocalDate(iso: string): Date {
  const u = new Date(iso);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
}

export type LatestScan = { id: string; overall_score: number | null; finished_at: string | null } | null;

/** Latest scan with status 'done' for one workspace (null if none). */
export const latestScanQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["latest-scan", workspaceId],
    queryFn: async (): Promise<LatestScan> => {
      const { data, error } = await getSupabase()
        .from("scan")
        .select("id, overall_score, finished_at")
        .eq("workspace_id", workspaceId)
        .eq("status", "done")
        .order("finished_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error("Could not load the latest scan.");
      return data;
    },
  });

export interface IssueRow {
  id: string;
  check_id: string;
  name: string;
  object: string;
  severity: Enums<"severity"> | null;
  affected_count: number;
  total_count: number;
  description: string | null;
}

const sevRank = { high: 0, medium: 1, low: 2 } as const;

/** Check results with a severity for a scan, worst first. */
export const scanIssuesQuery = (scanId: string) =>
  queryOptions({
    queryKey: ["scan-issues", scanId],
    queryFn: async (): Promise<IssueRow[]> => {
      const { data, error } = await getSupabase()
        .from("check_result")
        .select("id, check_id, object, severity, affected_count, total_count, check_config ( name, description )")
        .eq("scan_id", scanId)
        .not("severity", "is", null);
      if (error) throw new Error("Could not load issues.");
      return (data ?? [])
        .map((r) => {
          const cfg = r.check_config as { name: string; description: string | null } | null;
          return {
            id: r.id, check_id: r.check_id, object: r.object, severity: r.severity,
            affected_count: r.affected_count, total_count: r.total_count,
            name: cfg?.name ?? r.check_id, description: cfg?.description ?? null,
          };
        })
        .sort((a, b) => (sevRank[a.severity ?? "low"] - sevRank[b.severity ?? "low"]) || b.affected_count - a.affected_count);
    },
  });

export const issueQuery = (id: string) =>
  queryOptions({
    queryKey: ["issue", id],
    queryFn: async (): Promise<IssueRow | null> => {
      const { data, error } = await getSupabase()
        .from("check_result")
        .select("id, check_id, object, severity, affected_count, total_count, check_config ( name, description )")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error("Could not load this issue.");
      if (!data) return null;
      const cfg = data.check_config as { name: string; description: string | null } | null;
      return {
        id: data.id, check_id: data.check_id, object: data.object, severity: data.severity,
        affected_count: data.affected_count, total_count: data.total_count,
        name: cfg?.name ?? data.check_id, description: cfg?.description ?? null,
      };
    },
  });

export type ScanState = {
  id: string;
  status: Enums<"scan_status">;
  error: string | null;
  started_at: string | null;
  created_at: string;
  overall_score: number | null;
} | null;

/** Most recent scan of any status (used to follow progress). */
export const currentScanQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["current-scan", workspaceId],
    queryFn: async (): Promise<ScanState> => {
      const { data, error } = await getSupabase()
        .from("scan")
        .select("id, status, error, started_at, created_at, overall_score")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error("Could not load scan status.");
      return data;
    },
  });

export const hasConnectionQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["has-connection", workspaceId],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await getSupabase()
        .from("connection")
        .select("id")
        .eq("workspace_id", workspaceId)
        .is("revoked_at", null)
        .limit(1)
        .maybeSingle();
      if (error) return false;
      return !!data;
    },
  });

export const isScanActive = (s: ScanState | undefined) => s?.status === "queued" || s?.status === "running";

// ---------- P5: readiness dashboard ----------

export const READY_THRESHOLD = 65;

/** Scan type sent to scan-enqueue for a workspace plan. */
export function scanTypeForPlan(plan: Enums<"workspace_plan"> | undefined): Enums<"scan_type"> {
  if (plan === "audit" || plan === "sprint") return "audit";
  if (plan === "monitoring") return "monthly";
  return "snapshot";
}

export const PROFILES = [
  { id: "overall", label: "Overall" },
  { id: "customer_agent", label: "Customer agent" },
  { id: "prospecting_agent", label: "Prospecting agent" },
  { id: "data_agent", label: "Data agent" },
] as const;
export type ProfileId = (typeof PROFILES)[number]["id"];

export type DoneScan = { id: string; overall_score: number | null; finished_at: string | null };

/** Last N done scans, newest first. */
export const doneScansQuery = (workspaceId: string, limit = 6) =>
  queryOptions({
    queryKey: ["latest-scan", workspaceId, "history", limit],
    queryFn: async (): Promise<DoneScan[]> => {
      const { data, error } = await getSupabase()
        .from("scan")
        .select("id, overall_score, finished_at")
        .eq("workspace_id", workspaceId)
        .eq("status", "done")
        .order("finished_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error("Could not load scan history.");
      return data ?? [];
    },
  });

export const profileScoreQuery = (scanId: string | undefined, profile: ProfileId) =>
  queryOptions({
    queryKey: ["latest-scan", "profile-score", scanId, profile],
    enabled: !!scanId,
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await getSupabase().rpc("profile_score", { p_scan_id: scanId!, p_profile: profile });
      if (error) throw new Error("Could not load the profile score.");
      return data ?? null;
    },
  });

export const checkConfigsQuery = queryOptions({
  queryKey: ["check-configs"],
  queryFn: async () => {
    const { data, error } = await getSupabase()
      .from("check_config")
      .select("check_id, name, enabled")
      .order("name");
    if (error) throw new Error("Could not load checks.");
    return data ?? [];
  },
});

export const checkWeightsQuery = (profile: ProfileId) =>
  queryOptions({
    queryKey: ["check-weights", profile],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await getSupabase().from("check_weight").select("check_id, weight").eq("profile_id", profile);
      if (error) throw new Error("Could not load weights.");
      const out: Record<string, number> = {};
      for (const w of data ?? []) out[w.check_id] = w.weight;
      return out;
    },
  });

export type CountRow = { check_id: string; affected_count: number; total_count: number };

/** Counts only (no record IDs) for every check_result of a scan. */
export const scanCountsQuery = (scanId: string | undefined) =>
  queryOptions({
    queryKey: ["scan-issues", "counts", scanId],
    enabled: !!scanId,
    queryFn: async (): Promise<CountRow[]> => {
      const { data, error } = await getSupabase()
        .from("check_result")
        .select("check_id, affected_count, total_count")
        .eq("scan_id", scanId!);
      if (error) throw new Error("Could not load sub-scores.");
      return data ?? [];
    },
  });

/** Sub-score per check: 100 × (1 − Σaffected / Σtotal). Null when the check has no rows or Σtotal is 0. */
export function subScores(rows: CountRow[]): Record<string, number | null> {
  const acc: Record<string, { a: number; t: number }> = {};
  for (const r of rows) {
    const x = (acc[r.check_id] ??= { a: 0, t: 0 });
    x.a += r.affected_count;
    x.t += r.total_count;
  }
  const out: Record<string, number | null> = {};
  for (const [k, { a, t }] of Object.entries(acc)) out[k] = t > 0 ? 100 * (1 - a / t) : null;
  return out;
}

export const activeConnectionQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["connection", workspaceId, "portal"],
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("connection")
        .select("portal_id")
        .eq("workspace_id", workspaceId)
        .is("revoked_at", null)
        .order("connected_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
  });

export interface IssueDetail extends IssueRow {
  scan_id: string;
  details: Json;
  sample_record_ids: string[];
  thresholds: Json;
}

export const issueDetailQuery = (id: string) =>
  queryOptions({
    queryKey: ["issue", id, "detail"],
    queryFn: async (): Promise<IssueDetail | null> => {
      const { data, error } = await getSupabase()
        .from("check_result")
        .select("id, scan_id, check_id, object, severity, affected_count, total_count, details, sample_record_ids, check_config ( name, description, severity_thresholds )")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error("Could not load this issue.");
      if (!data) return null;
      const cfg = data.check_config as { name: string; description: string | null; severity_thresholds: Json } | null;
      return {
        id: data.id, scan_id: data.scan_id, check_id: data.check_id, object: data.object, severity: data.severity,
        affected_count: data.affected_count, total_count: data.total_count,
        details: data.details, sample_record_ids: data.sample_record_ids ?? [],
        name: cfg?.name ?? data.check_id, description: cfg?.description ?? null,
        thresholds: cfg?.severity_thresholds ?? null,
      };
    },
  });

const HUBSPOT_OBJECT: Record<string, string> = {
  contact: "0-1", contacts: "0-1",
  company: "0-2", companies: "0-2",
  deal: "0-3", deals: "0-3",
  ticket: "0-5", tickets: "0-5",
};

export function hubspotRecordUrl(portalId: string | number | null | undefined, object: string, recordId: string): string | null {
  const type = HUBSPOT_OBJECT[object.toLowerCase()];
  if (!portalId || !type) return null;
  return `https://app.hubspot.com/contacts/${encodeURIComponent(String(portalId))}/record/${type}/${encodeURIComponent(recordId)}`;
}

/** {high: 0.95, medium: 0.98} or {high: 95, ...} → "High below 95% clean · Medium below 98% clean". */
export function formatThresholds(t: Json): string | null {
  if (!t || typeof t !== "object" || Array.isArray(t)) return null;
  const pct = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return `${+(n <= 1 ? n * 100 : n).toFixed(1)}%`;
  };
  const parts: string[] = [];
  const h = pct((t as Record<string, unknown>)["high"]);
  const m = pct((t as Record<string, unknown>)["medium"]);
  if (h) parts.push(`High below ${h} clean`);
  if (m) parts.push(`Medium below ${m} clean`);
  return parts.length ? parts.join(" · ") : null;
}
