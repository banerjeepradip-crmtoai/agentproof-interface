import { FunctionRegion } from "@supabase/supabase-js";
import { getSupabase } from "./client";

/** Invoke an Edge Function pinned to Frankfurt (eu-central-1) for GDPR data residency. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function invokeFn<T = any>(name: string, body: Record<string, unknown> = {}) {
  return getSupabase().functions.invoke<T>(name, { body, region: FunctionRegion.EuCentral1 });
}
