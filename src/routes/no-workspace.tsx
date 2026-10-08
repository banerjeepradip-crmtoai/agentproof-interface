import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogoMark, Panel } from "@/components/agentproof";
import { RequireAuth } from "@/components/auth-guards";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/no-workspace")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "No workspace yet — AgentProof" },
      { name: "description", content: "Your account isn't linked to a workspace yet." },
      { property: "og:title", content: "No workspace yet — AgentProof" },
      { property: "og:description", content: "Your account isn't linked to a workspace yet." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <NoWorkspace />
    </RequireAuth>
  ),
});

function NoWorkspace() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4">
      <LogoMark className="text-xl" />
      <Panel className="w-full max-w-sm p-6 text-center">
        <h1 className="text-xl font-semibold">No workspace yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">Contact InsightBridge Consulting to get access.</p>
        <Button
          className="mt-6 w-full"
          variant="outline"
          onClick={async () => {
            await qc.cancelQueries();
            qc.clear();
            await signOut();
            navigate({ to: "/login", replace: true });
          }}
        >
          Sign out
        </Button>
      </Panel>
    </div>
  );
}
