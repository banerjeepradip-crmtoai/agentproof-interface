export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      agent: {
        Row: { confirmed_at: string | null; created_at: string; depends_on_fields: string[]; enabled: boolean; id: string; inventory_source: string; licensed: boolean; owner: string | null; pass_threshold: number; purpose: string | null; vendor_agent_name: string; weight_profile_id: string | null; workspace_id: string }
        Insert: { confirmed_at?: string | null; created_at?: string; depends_on_fields?: string[]; enabled?: boolean; id?: string; inventory_source?: string; licensed?: boolean; owner?: string | null; pass_threshold?: number; purpose?: string | null; vendor_agent_name: string; weight_profile_id?: string | null; workspace_id: string }
        Update: { confirmed_at?: string | null; created_at?: string; depends_on_fields?: string[]; enabled?: boolean; id?: string; inventory_source?: string; licensed?: boolean; owner?: string | null; pass_threshold?: number; purpose?: string | null; vendor_agent_name?: string; weight_profile_id?: string | null; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "agent_weight_profile_id_fkey"; columns: ["weight_profile_id"]; isOneToOne: false; referencedRelation: "weight_profile"; referencedColumns: ["id"] },
          { foreignKeyName: "agent_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      agent_test: {
        Row: { agent_id: string; created_at: string; expected: string; id: string; input: string; name: string; workspace_id: string }
        Insert: { agent_id: string; created_at?: string; expected: string; id?: string; input: string; name: string; workspace_id: string }
        Update: { agent_id?: string; created_at?: string; expected?: string; id?: string; input?: string; name?: string; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "agent_test_agent_id_fkey"; columns: ["agent_id"]; isOneToOne: false; referencedRelation: "agent"; referencedColumns: ["id"] },
          { foreignKeyName: "agent_test_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      agent_test_run: {
        Row: { agent_test_id: string; credits_used: number | null; id: string; output: string | null; passed: boolean; run_at: string; run_batch: string; workspace_id: string }
        Insert: { agent_test_id: string; credits_used?: number | null; id?: string; output?: string | null; passed: boolean; run_at?: string; run_batch: string; workspace_id: string }
        Update: { agent_test_id?: string; credits_used?: number | null; id?: string; output?: string | null; passed?: boolean; run_at?: string; run_batch?: string; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "agent_test_run_agent_test_id_fkey"; columns: ["agent_test_id"]; isOneToOne: false; referencedRelation: "agent_test"; referencedColumns: ["id"] },
          { foreignKeyName: "agent_test_run_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      alert: {
        Row: { channel: string | null; created_at: string; id: string; metric: string; scan_id: string | null; sent_at: string | null; threshold: number; value: number; workspace_id: string }
        Insert: { channel?: string | null; created_at?: string; id?: string; metric: string; scan_id?: string | null; sent_at?: string | null; threshold: number; value: number; workspace_id: string }
        Update: { channel?: string | null; created_at?: string; id?: string; metric?: string; scan_id?: string | null; sent_at?: string | null; threshold?: number; value?: number; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "alert_scan_id_fkey"; columns: ["scan_id"]; isOneToOne: false; referencedRelation: "scan"; referencedColumns: ["id"] },
          { foreignKeyName: "alert_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      audit_log: {
        Row: { action: string; actor: string; actor_user: string | null; created_at: string; details: Json; id: number; workspace_id: string | null }
        Insert: { action: string; actor: string; actor_user?: string | null; created_at?: string; details?: Json; id?: never; workspace_id?: string | null }
        Update: { action?: string; actor?: string; actor_user?: string | null; created_at?: string; details?: Json; id?: never; workspace_id?: string | null }
        Relationships: [
          { foreignKeyName: "audit_log_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      change: {
        Row: { after_value: string | null; applied_at: string | null; applied_by: string | null; before_value: string | null; change_set_id: string; field: string | null; id: string; merge_from_record_id: string | null; object: string; record_id: string; reverted_at: string | null; workspace_id: string }
        Insert: { after_value?: string | null; applied_at?: string | null; applied_by?: string | null; before_value?: string | null; change_set_id: string; field?: string | null; id?: string; merge_from_record_id?: string | null; object: string; record_id: string; reverted_at?: string | null; workspace_id: string }
        Update: { after_value?: string | null; applied_at?: string | null; applied_by?: string | null; before_value?: string | null; change_set_id?: string; field?: string | null; id?: string; merge_from_record_id?: string | null; object?: string; record_id?: string; reverted_at?: string | null; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "change_change_set_id_fkey"; columns: ["change_set_id"]; isOneToOne: false; referencedRelation: "change_set"; referencedColumns: ["id"] },
          { foreignKeyName: "change_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      change_set: {
        Row: { applied_at: string | null; approved_at: string | null; approved_by: string | null; created_at: string; created_by: string | null; delete_snapshot_at: string | null; description: string | null; environment: string; id: string; one_way: boolean; reverted_at: string | null; status: Database["public"]["Enums"]["change_set_status"]; title: string; workspace_id: string }
        Insert: { applied_at?: string | null; approved_at?: string | null; approved_by?: string | null; created_at?: string; created_by?: string | null; delete_snapshot_at?: string | null; description?: string | null; environment?: string; id?: string; one_way?: boolean; reverted_at?: string | null; status?: Database["public"]["Enums"]["change_set_status"]; title: string; workspace_id: string }
        Update: { applied_at?: string | null; approved_at?: string | null; approved_by?: string | null; created_at?: string; created_by?: string | null; delete_snapshot_at?: string | null; description?: string | null; environment?: string; id?: string; one_way?: boolean; reverted_at?: string | null; status?: Database["public"]["Enums"]["change_set_status"]; title?: string; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "change_set_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      check_config: {
        Row: { check_id: string; description: string | null; enabled: boolean; name: string; params: Json; severity_thresholds: Json }
        Insert: { check_id: string; description?: string | null; enabled?: boolean; name: string; params?: Json; severity_thresholds?: Json }
        Update: { check_id?: string; description?: string | null; enabled?: boolean; name?: string; params?: Json; severity_thresholds?: Json }
        Relationships: []
      }
      check_result: {
        Row: { affected_count: number; check_id: string; details: Json; id: string; object: string; sample_record_ids: string[]; scan_id: string; score: number | null; severity: Database["public"]["Enums"]["severity"] | null; total_count: number; workspace_id: string }
        Insert: { affected_count?: number; check_id: string; details?: Json; id?: string; object: string; sample_record_ids?: string[]; scan_id: string; score?: number | null; severity?: Database["public"]["Enums"]["severity"] | null; total_count?: number; workspace_id: string }
        Update: { affected_count?: number; check_id?: string; details?: Json; id?: string; object?: string; sample_record_ids?: string[]; scan_id?: string; score?: number | null; severity?: Database["public"]["Enums"]["severity"] | null; total_count?: number; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "check_result_check_id_fkey"; columns: ["check_id"]; isOneToOne: false; referencedRelation: "check_config"; referencedColumns: ["check_id"] },
          { foreignKeyName: "check_result_scan_id_fkey"; columns: ["scan_id"]; isOneToOne: false; referencedRelation: "scan"; referencedColumns: ["id"] },
          { foreignKeyName: "check_result_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      check_weight: {
        Row: { check_id: string; profile_id: string; weight: number }
        Insert: { check_id: string; profile_id: string; weight?: number }
        Update: { check_id?: string; profile_id?: string; weight?: number }
        Relationships: [
          { foreignKeyName: "check_weight_check_id_fkey"; columns: ["check_id"]; isOneToOne: false; referencedRelation: "check_config"; referencedColumns: ["check_id"] },
          { foreignKeyName: "check_weight_profile_id_fkey"; columns: ["profile_id"]; isOneToOne: false; referencedRelation: "weight_profile"; referencedColumns: ["id"] },
        ]
      }
      deletion_certificate: {
        Row: { id: string; workspace_id: string | null; client_name: string; crm_type: Database["public"]["Enums"]["crm_type"]; portal_id: string | null; requested_by: string | null; requested_role: string; crm_access_revoked: boolean; deleted: Json; retained: Json; issued_at: string }
        Insert: { id?: string; workspace_id?: string | null; client_name: string; crm_type: Database["public"]["Enums"]["crm_type"]; portal_id?: string | null; requested_by?: string | null; requested_role: string; crm_access_revoked: boolean; deleted?: Json; retained?: Json; issued_at?: string }
        Update: { id?: string; workspace_id?: string | null; client_name?: string; crm_type?: Database["public"]["Enums"]["crm_type"]; portal_id?: string | null; requested_by?: string | null; requested_role?: string; crm_access_revoked?: boolean; deleted?: Json; retained?: Json; issued_at?: string }
        Relationships: [
          { foreignKeyName: "deletion_certificate_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      compliance_item: {
        Row: { completed_at: string | null; created_at: string; due_at: string | null; evidence: string | null; id: string; kind: string; status: string; title: string; workspace_id: string }
        Insert: { completed_at?: string | null; created_at?: string; due_at?: string | null; evidence?: string | null; id?: string; kind: string; status?: string; title: string; workspace_id: string }
        Update: { completed_at?: string | null; created_at?: string; due_at?: string | null; evidence?: string | null; id?: string; kind?: string; status?: string; title?: string; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "compliance_item_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      connection: {
        Row: { access_mode: string; api_domain: string | null; connected_at: string; crm_type: Database["public"]["Enums"]["crm_type"]; data_region: string | null; id: string; portal_id: string | null; revoked_at: string | null; scopes: string[]; vault_secret_id: string | null; workspace_id: string }
        Insert: { access_mode?: string; api_domain?: string | null; connected_at?: string; crm_type: Database["public"]["Enums"]["crm_type"]; data_region?: string | null; id?: string; portal_id?: string | null; revoked_at?: string | null; scopes?: string[]; vault_secret_id?: string | null; workspace_id: string }
        Update: { access_mode?: string; api_domain?: string | null; connected_at?: string; crm_type?: Database["public"]["Enums"]["crm_type"]; data_region?: string | null; id?: string; portal_id?: string | null; revoked_at?: string | null; scopes?: string[]; vault_secret_id?: string | null; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "connection_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      oauth_state: {
        Row: { access_mode: string; code_verifier: string | null; created_at: string; created_by: string | null; crm_type: Database["public"]["Enums"]["crm_type"]; state: string; workspace_id: string }
        Insert: { access_mode?: string; code_verifier?: string | null; created_at?: string; created_by?: string | null; crm_type: Database["public"]["Enums"]["crm_type"]; state: string; workspace_id: string }
        Update: { access_mode?: string; code_verifier?: string | null; created_at?: string; created_by?: string | null; crm_type?: Database["public"]["Enums"]["crm_type"]; state?: string; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "oauth_state_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      profiles: {
        Row: { created_at: string; full_name: string | null; id: string; is_consultant: boolean }
        Insert: { created_at?: string; full_name?: string | null; id: string; is_consultant?: boolean }
        Update: { created_at?: string; full_name?: string | null; id?: string; is_consultant?: boolean }
        Relationships: []
      }
      report: {
        Row: { created_at: string; id: string; kind: string; scan_id: string | null; shared_with_client_at: string | null; storage_path: string | null; workspace_id: string }
        Insert: { created_at?: string; id?: string; kind: string; scan_id?: string | null; shared_with_client_at?: string | null; storage_path?: string | null; workspace_id: string }
        Update: { created_at?: string; id?: string; kind?: string; scan_id?: string | null; shared_with_client_at?: string | null; storage_path?: string | null; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "report_scan_id_fkey"; columns: ["scan_id"]; isOneToOne: false; referencedRelation: "scan"; referencedColumns: ["id"] },
          { foreignKeyName: "report_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      scan: {
        Row: { created_at: string; created_by: string | null; error: string | null; finished_at: string | null; id: string; overall_score: number | null; pending_objects: number; started_at: string | null; status: Database["public"]["Enums"]["scan_status"]; type: Database["public"]["Enums"]["scan_type"]; workspace_id: string }
        Insert: { created_at?: string; created_by?: string | null; error?: string | null; finished_at?: string | null; id?: string; overall_score?: number | null; pending_objects?: number; started_at?: string | null; status?: Database["public"]["Enums"]["scan_status"]; type: Database["public"]["Enums"]["scan_type"]; workspace_id: string }
        Update: { created_at?: string; created_by?: string | null; error?: string | null; finished_at?: string | null; id?: string; overall_score?: number | null; pending_objects?: number; started_at?: string | null; status?: Database["public"]["Enums"]["scan_status"]; type?: Database["public"]["Enums"]["scan_type"]; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "scan_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
      scan_dup_key: {
        Row: { key_type: string; key_value: string; object: string; record_id: string; scan_id: string }
        Insert: { key_type: string; key_value: string; object: string; record_id: string; scan_id: string }
        Update: { key_type?: string; key_value?: string; object?: string; record_id?: string; scan_id?: string }
        Relationships: [
          { foreignKeyName: "scan_dup_key_scan_id_fkey"; columns: ["scan_id"]; isOneToOne: false; referencedRelation: "scan"; referencedColumns: ["id"] },
        ]
      }
      weight_profile: {
        Row: { id: string; name: string }
        Insert: { id: string; name: string }
        Update: { id?: string; name?: string }
        Relationships: []
      }
      workspace: {
        Row: { client_name: string; country: string | null; created_at: string; created_by: string | null; crm_type: Database["public"]["Enums"]["crm_type"]; data_region: string | null; dpa_signed_at: string | null; id: string; monthly_test_credit_cap: number | null; next_scan_at: string | null; plan: Database["public"]["Enums"]["workspace_plan"]; status: Database["public"]["Enums"]["workspace_status"]; store_sample_ids: boolean; sample_id_retention_days: number }
        Insert: { client_name: string; country?: string | null; created_at?: string; created_by?: string | null; crm_type: Database["public"]["Enums"]["crm_type"]; data_region?: string | null; dpa_signed_at?: string | null; id?: string; monthly_test_credit_cap?: number | null; next_scan_at?: string | null; plan?: Database["public"]["Enums"]["workspace_plan"]; status?: Database["public"]["Enums"]["workspace_status"]; store_sample_ids?: boolean; sample_id_retention_days?: number }
        Update: { client_name?: string; country?: string | null; created_at?: string; created_by?: string | null; crm_type?: Database["public"]["Enums"]["crm_type"]; data_region?: string | null; dpa_signed_at?: string | null; id?: string; monthly_test_credit_cap?: number | null; next_scan_at?: string | null; plan?: Database["public"]["Enums"]["workspace_plan"]; status?: Database["public"]["Enums"]["workspace_status"]; store_sample_ids?: boolean; sample_id_retention_days?: number }
        Relationships: []
      }
      workspace_member: {
        Row: { created_at: string; role: Database["public"]["Enums"]["member_role"]; user_id: string; workspace_id: string }
        Insert: { created_at?: string; role: Database["public"]["Enums"]["member_role"]; user_id: string; workspace_id: string }
        Update: { created_at?: string; role?: Database["public"]["Enums"]["member_role"]; user_id?: string; workspace_id?: string }
        Relationships: [
          { foreignKeyName: "workspace_member_workspace_id_fkey"; columns: ["workspace_id"]; isOneToOne: false; referencedRelation: "workspace"; referencedColumns: ["id"] },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      accumulate_check: { Args: { p_affected: number; p_check_id: string; p_details?: Json; p_object: string; p_sample_ids?: string[]; p_scan_id: string; p_total: number }; Returns: undefined }
      complete_scan_object: { Args: { p_scan_id: string }; Returns: boolean }
      decide_change_set: { Args: { p_approve: boolean; p_change_set_id: string }; Returns: undefined }
      delete_crm_token: { Args: { p_connection_id: string }; Returns: undefined }
      finalize_scan: { Args: { p_scan_id: string }; Returns: number }
      profile_score: { Args: { p_profile?: string; p_scan_id: string }; Returns: number }
      queue_archive: { Args: { p_msg_id: number }; Returns: boolean }
      queue_read: { Args: { p_qty?: number; p_vt?: number }; Returns: { message: Json; msg_id: number; read_ct: number }[] }
      queue_send: { Args: { p_delay?: number; p_msg: Json }; Returns: number }
      read_crm_token: { Args: { p_connection_id: string }; Returns: string }
      store_crm_token: { Args: { p_connection_id: string; p_refresh_token: string }; Returns: string }
    }
    Enums: {
      change_set_status: "draft" | "proposed" | "approved" | "rejected" | "applied" | "reverted"
      crm_type: "hubspot" | "zoho"
      member_role: "client_admin" | "client_viewer"
      scan_status: "queued" | "running" | "done" | "failed"
      scan_type: "snapshot" | "audit" | "monthly"
      severity: "high" | "medium" | "low"
      workspace_plan: "snapshot" | "audit" | "sprint" | "monitoring"
      workspace_status: "active" | "paused" | "closed"
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database["public"]
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]

export const Constants = {
  public: {
    Enums: {
      change_set_status: ["draft", "proposed", "approved", "rejected", "applied", "reverted"],
      crm_type: ["hubspot", "zoho"],
      member_role: ["client_admin", "client_viewer"],
      scan_status: ["queued", "running", "done", "failed"],
      scan_type: ["snapshot", "audit", "monthly"],
      severity: ["high", "medium", "low"],
      workspace_plan: ["snapshot", "audit", "sprint", "monitoring"],
      workspace_status: ["active", "paused", "closed"],
    },
  },
} as const
