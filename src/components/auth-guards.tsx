import { useQuery } from "@tanstack/react-query";
import { Navigate, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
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

/** Signed-in gate. Renders a loader during SSR / session restore, so nothing protected flashes. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const href = useRouterState({ select: (s) => s.location.href });
  if (loading) return <FullPageLoading />;
  if (!user) return <Navigate to="/login" search={{ redirect: href }} replace />;
  return <>{children}</>;
}

export function RequireConsultant({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  return (
    <RequireAuth>
      {profile?.is_consultant ? children : <Navigate to="/" replace />}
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
  if (!q.data) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function RequirePortalAccess({ workspaceId, children }: { workspaceId: string; children: ReactNode }) {
  return (
    <RequireAuth>
      <PortalAccess workspaceId={workspaceId}>{children}</PortalAccess>
    </RequireAuth>
  );
}
