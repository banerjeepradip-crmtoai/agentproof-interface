import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { AccountMenu } from "@/components/agentproof";
import { RequirePortalAccess } from "@/components/auth-guards";
import { workspaceQuery } from "@/lib/workspaces";

export const portalSections = [
  { slug: "approvals", title: "Approvals" },
  { slug: "reports", title: "Reports" },
  { slug: "compliance-pack", title: "Compliance pack" },
  { slug: "connection", title: "Connection" },
] as const;

export const Route = createFileRoute("/portal/$workspaceId")({
  ssr: false,
  component: GuardedPortal,
});

const linkCls = "inline-flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent px-3 data-[status=active]:border-primary data-[status=active]:text-foreground text-sm font-medium text-muted-foreground hover:text-foreground";

function GuardedPortal() {
  const { workspaceId } = Route.useParams();
  return (
    <RequirePortalAccess workspaceId={workspaceId}>
      <PortalLayout workspaceId={workspaceId} />
    </RequirePortalAccess>
  );
}

function PortalLayout({ workspaceId }: { workspaceId: string }) {
  const { data: ws } = useQuery(workspaceQuery(workspaceId));
  return (
    <div className="min-h-screen bg-background">
      <header className="bg-portal-bar text-portal-bar-foreground">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-3 px-4 py-2">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{ws?.client_name ?? "\u00a0"}</p>
            <p className="text-xs text-portal-bar-muted">CRM readiness · by InsightBridge Consulting</p>
          </div>
          <div className="ml-auto"><AccountMenu variant="portal" /></div>
        </div>
      </header>
      <nav aria-label="Portal" className="border-b border-border bg-card">
        <ul className="mx-auto flex max-w-6xl overflow-x-auto px-4">
          <li><Link to="/portal/$workspaceId" params={{ workspaceId }} activeOptions={{ exact: true }} className={linkCls}>Overview</Link></li>
          {portalSections.map((s) => (
            <li key={s.slug}><Link to="/portal/$workspaceId/$section" params={{ workspaceId, section: s.slug }} className={linkCls}>{s.title}</Link></li>
          ))}
        </ul>
      </nav>
      <main className="mx-auto max-w-6xl p-4 md:p-8"><Outlet /></main>
    </div>
  );
}
