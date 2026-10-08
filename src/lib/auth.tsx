import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getSupabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Profile = Pick<Tables<"profiles">, "id" | "full_name" | "is_consultant">;

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("id, full_name, is_consultant")
    .eq("id", userId)
    .maybeSingle();
  if (error) console.error("Profile load failed", error.code);
  return data ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    let active = true;
    let currentUserId: string | null = null;

    const apply = async (s: Session | null) => {
      setSession(s);
      const uid = s?.user.id ?? null;
      if (uid === currentUserId && !loading) return;
      currentUserId = uid;
      if (!uid) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const p = await fetchProfile(uid);
      if (!active || currentUserId !== uid) return;
      setProfile(p);
      setLoading(false);
    };

    // Listener first, then initial session. Defer async work out of the callback.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setTimeout(() => void apply(s), 0);
    });
    supabase.auth.getSession().then(({ data }) => apply(data.session));

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signOut = useCallback(async () => {
    await getSupabase().auth.signOut();
  }, []);

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, profile, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export type HomeTarget =
  | { kind: "consultant" }
  | { kind: "portal"; workspaceId: string }
  | { kind: "picker" }
  | { kind: "none" };

export interface Membership {
  workspace_id: string;
  role: Tables<"workspace_member">["role"];
  client_name: string;
}

export async function fetchMemberships(userId: string): Promise<Membership[]> {
  const { data, error } = await getSupabase()
    .from("workspace_member")
    .select("workspace_id, role, workspace:workspace_id ( client_name )")
    .eq("user_id", userId);
  if (error) throw new Error("Could not load your workspaces.");
  return (data ?? []).map((m) => ({
    workspace_id: m.workspace_id,
    role: m.role,
    client_name: (m.workspace as { client_name: string } | null)?.client_name ?? "Workspace",
  }));
}

export async function resolveHome(userId: string, profile: Profile | null): Promise<HomeTarget> {
  if (profile?.is_consultant) return { kind: "consultant" };
  const ms = await fetchMemberships(userId);
  if (ms.length === 1) return { kind: "portal", workspaceId: ms[0].workspace_id };
  if (ms.length > 1) return { kind: "picker" };
  return { kind: "none" };
}

/** Only allow same-origin relative paths as a post-login redirect. */
export function safeRedirect(path: unknown): string | null {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") ? path : null;
}
