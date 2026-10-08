import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { FullPageLoading } from "@/components/auth-guards";
import { resolveHome, useAuth } from "@/lib/auth";

/** Sends a signed-in user to the right home for their role (or to `target` if given). */
export function useHomeRedirect(target?: string | null) {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    if (target) {
      navigate({ href: target, replace: true });
      return;
    }
    let cancelled = false;
    resolveHome(user.id, profile)
      .then((h) => {
        if (cancelled) return;
        if (h.kind === "consultant") navigate({ to: "/workspaces", replace: true });
        else if (h.kind === "portal") navigate({ to: "/portal/$workspaceId", params: { workspaceId: h.workspaceId }, replace: true });
        else if (h.kind === "picker") navigate({ to: "/choose-workspace", replace: true });
        else navigate({ to: "/no-workspace", replace: true });
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [loading, user, profile, target, navigate]);

  return { error };
}

export function HomeRedirect() {
  const { error } = useHomeRedirect();
  if (error) return <FullPageLoading label={error} />;
  return <FullPageLoading />;
}
