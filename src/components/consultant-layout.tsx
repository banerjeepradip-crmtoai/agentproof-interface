import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useParams } from "@tanstack/react-router";
import { AccountMenu, LogoMark, WorkspaceSwitcher } from "@/components/agentproof";
import { workspacesQuery } from "@/lib/workspaces";

export const consultantSections = [
  { slug: "agent-readiness", title: "Agent readiness" },
  { slug: "fix-workbench", title: "Fix workbench" },
  { slug: "test-harness", title: "Test harness" },
  { slug: "monitor", title: "Monitor" },
  { slug: "compliance-pack", title: "Compliance pack" },
  { slug: "reports", title: "Reports" },
] as const;

const linkCls =
  "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground";
const activeCls = "bg-accent text-accent-foreground";

export function ConsultantLayout() {
  const params = useParams({ strict: false }) as { id?: string };
  const { data: workspaces } = useQuery(workspacesQuery);
  const wsId = params.id ?? workspaces?.[0]?.id;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-card px-4">
        <Link to="/workspaces" className="flex min-h-11 items-center rounded-md" aria-label="AgentProof home">
          <LogoMark />
        </Link>
        <div className="ml-2 hidden sm:block">
          <WorkspaceSwitcher currentId={params.id} />
        </div>
        <div className="ml-auto">
          <AccountMenu />
        </div>
      </header>
      <div className="flex flex-col md:flex-row">
        <nav aria-label="Main" className="border-b border-border bg-card p-3 md:min-h-[calc(100vh-4rem)] md:w-60 md:border-b-0 md:border-r">
          <div className="mb-3 sm:hidden">
            <WorkspaceSwitcher currentId={params.id} />
          </div>
          <ul className="grid grid-cols-2 gap-1 md:grid-cols-1">
            <li>
              <Link to="/workspaces" className={linkCls} activeProps={{ className: activeCls }}>Workspaces</Link>
            </li>
            {wsId ? (
              <>
                <li>
                  <Link to="/w/$id" params={{ id: wsId }} activeOptions={{ exact: true }} className={linkCls} activeProps={{ className: activeCls }}>Readiness dashboard</Link>
                </li>
                <li>
                  <Link to="/w/$id/issues" params={{ id: wsId }} className={linkCls} activeProps={{ className: activeCls }}>Issues</Link>
                </li>
                {consultantSections.map((s) => (
                  <li key={s.slug}>
                    <Link to="/w/$id/$section" params={{ id: wsId, section: s.slug }} className={linkCls} activeProps={{ className: activeCls }}>{s.title}</Link>
                  </li>
                ))}
              </>
            ) : (
              <li className="px-3 py-2 text-sm text-muted-foreground">Select a workspace to see more.</li>
            )}
          </ul>
        </nav>
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
