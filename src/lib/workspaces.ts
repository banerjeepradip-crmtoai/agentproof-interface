import { queryOptions } from "@tanstack/react-query";
import { getSupabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type WorkspaceRow = Pick<
  Tables<"workspace">,
  "id" | "client_name" | "country" | "crm_type" | "data_region" | "plan" | "status" | "dpa_signed_at" | "next_scan_at"
>;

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

export const workspaceQuery = (id: string) =>
  queryOptions({
    queryKey: ["workspace", id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("workspace")
        .select("id, client_name, crm_type")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error("Could not load workspace.");
      return data;
    },
  });

export const crmLabel = (t: Tables<"workspace">["crm_type"]) => (t === "hubspot" ? "HubSpot" : "Zoho");
export const formatDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");
