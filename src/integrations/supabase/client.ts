import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Publishable key: safe in the browser; Row-Level Security protects the data.
const SUPABASE_URL =
  import.meta.env['VITE_SUPABASE_URL'] || "https://ldqctvxunctuafeklqhk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] || "sb_publishable_giBVSzc--aBBRsV-e1JCcg_SCC7cBqP";

let client: SupabaseClient<Database> | null = null;

/** Browser-only, lazily created client. Never call during SSR. */
export function getSupabase(): SupabaseClient<Database> {
  if (typeof window === "undefined") {
    throw new Error("Supabase client is browser-only");
  }
  if (!client) {
    client = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: window.localStorage,
      },
    });
  }
  return client;
}
