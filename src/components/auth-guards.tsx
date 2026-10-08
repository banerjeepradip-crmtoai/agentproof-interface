import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { getSupabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export function FullPageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
        {label}
      </div>
    </div>
  );
}

/** Navigates once on mount; renders a loader meanwhile. */
function Redirect({ to, redirect }: { to: "/login" | "/"; redirect?: string }) {
  const navigate = useNavigate();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (to === "/login") navigate({ to: "/login", search: { redirect }, replace: true });
    else navigate({ to: "/", replace: true });
  }, [navigate, to, redirect]);
  return <FullPageLoading />;
}

/** Signed-in gate. Renders a loader during SSR / session restore, so nothing protected flashes. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const href = useRouterState({ select: (s) => s.location.href });
  if (loading) return <FullPageLoading />;
  if (!user) return <Redirect to="/login" redirect={href} />;
  return <>{children}</>;
}

export function RequireConsultant({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  return (
    <RequireAuth>
      {profile?.is_consultant ? children : <Redirect to="/" />}
    </RequireAuth>
  );
}

function PortalAccess({ workspaceId, children }: { workspaceId: string; children: ReactNode }) {
  const { user, profile } = useAuth();
  const isConsultant = !!profile?.is_consultant;
  const q = useQuery({
    queryKey: ["membership", user?.id, workspaceId],
    enabled: !!user && !isConsultant,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("workspace_member")
        .select("workspace_id")
        .eq("user_id", user!.id)
        .eq("workspace_id", workspaceId)
        .maybeSingle();
      if (error) throw new Error("Access check failed");
      return !!data;
    },
  });
  if (isConsultant) return <>{children}</>;
  if (q.isPending) return <FullPageLoading label="Checking access…" />;
  if (!q.data) return <Redirect to="/" />;
  return <>{children}</>;
}

export function RequirePortalAccess({ workspaceId, children }: { workspaceId: string; children: ReactNode }) {
  return (
    <RequireAuth>
      <PortalAccess workspaceId={workspaceId}>{children}</PortalAccess>
    </RequireAuth>
  );
}
