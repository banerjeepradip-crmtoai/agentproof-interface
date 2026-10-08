import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AccountMenu, LogoMark, Panel } from "@/components/agentproof";
import { RequireAuth } from "@/components/auth-guards";
import { fetchMemberships, useAuth } from "@/lib/auth";

export const Route = createFileRoute("/choose-workspace")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Choose a workspace — AgentProof" },
      { name: "description", content: "Pick which client workspace to open." },
      { property: "og:title", content: "Choose a workspace — AgentProof" },
      { property: "og:description", content: "Pick which client workspace to open." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Picker />
    </RequireAuth>
  ),
});

function Picker() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["memberships", user!.id], queryFn: () => fetchMemberships(user!.id) });
  return (
    <div className="min-h-screen bg-background">
      <header className="flex h-16 items-center border-b border-border bg-card px-4">
        <LogoMark />
        <div className="ml-auto"><AccountMenu /></div>
      </header>
      <main className="mx-auto max-w-lg p-4 md:p-8">
        <h1 className="mb-4 text-2xl font-semibold tracking-tight">Choose a workspace</h1>
        <Panel className="p-2">
          {q.isPending ? (
            <p role="status" className="p-3 text-sm text-muted-foreground">Loading…</p>
          ) : q.error ? (
            <p role="alert" className="p-3 text-sm text-destructive">{q.error.message}</p>
          ) : (
            <ul>
              {q.data.map((m) => (
                <li key={m.workspace_id}>
                  <Link to="/portal/$workspaceId" params={{ workspaceId: m.workspace_id }} className="flex min-h-11 items-center justify-between rounded-lg px-3 hover:bg-muted">
                    <span className="font-medium">{m.client_name}</span>
                    <span className="text-xs text-muted-foreground">{m.role === "client_admin" ? "Admin" : "Viewer"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </main>
    </div>
  );
}
