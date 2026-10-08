import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { AccountMenu } from "@/components/agentproof";
import { getWorkspace } from "@/lib/placeholder-data";

export const portalSections = [
  { slug: "approvals", title: "Approvals" },
  { slug: "reports", title: "Reports" },
  { slug: "compliance-pack", title: "Compliance pack" },
  { slug: "connection", title: "Connection" },
] as const;

export const Route = createFileRoute("/portal/$workspaceId")({
  component: PortalLayout,
});

const linkCls = "inline-flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground";
const activeCls = "border-primary text-foreground";

function PortalLayout() {
  const { workspaceId } = Route.useParams();
  const ws = getWorkspace(workspaceId);
  return (
    <div className="min-h-screen bg-background">
      <header className="bg-portal-bar text-portal-bar-foreground">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-3 px-4 py-2">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{ws.client}</p>
            <p className="text-xs text-portal-bar-muted">CRM readiness · by InsightBridge Consulting</p>
          </div>
          <div className="ml-auto"><AccountMenu variant="portal" /></div>
        </div>
      </header>
      <nav aria-label="Portal" className="border-b border-border bg-card">
        <ul className="mx-auto flex max-w-6xl overflow-x-auto px-4">
          <li><Link to="/portal/$workspaceId" params={{ workspaceId }} activeOptions={{ exact: true }} className={linkCls} activeProps={{ className: activeCls }}>Overview</Link></li>
          {portalSections.map((s) => (
            <li key={s.slug}><Link to="/portal/$workspaceId/$section" params={{ workspaceId, section: s.slug }} className={linkCls} activeProps={{ className: activeCls }}>{s.title}</Link></li>
          ))}
        </ul>
      </nav>
      <main className="mx-auto max-w-6xl p-4 md:p-8"><Outlet /></main>
    </div>
  );
}
