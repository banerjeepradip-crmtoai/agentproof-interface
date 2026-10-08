import { queryOptions } from "@tanstack/react-query";
import { getSupabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/lib/database.types";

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
        .select("id, client_name, country, crm_type, data_region, plan, status, dpa_signed_at, next_scan_at")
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

/** A picked calendar date → ISO timestamp at 00:00 UTC of that same calendar day. */
export function dateToUtcMidnightIso(d: Date): string {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString();
}

/** Stored timestamp → local Date showing the same UTC calendar day. */
export function utcIsoToLocalDate(iso: string): Date {
  const u = new Date(iso);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
}
