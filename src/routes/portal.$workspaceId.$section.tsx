import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/agentproof";
import { crmLabel, formatDate, workspaceQuery } from "@/lib/workspaces";
import { portalSections } from "./portal.$workspaceId";

export const Route = createFileRoute("/portal/$workspaceId/$section")({
  loader: ({ params }) => {
    const s = portalSections.find((x) => x.slug === params.section);
    if (!s) throw notFound();
    return { title: s.title, slug: s.slug };
  },
  head: ({ loaderData }) => {
    const t = `${loaderData?.title ?? "Section"} — Client portal`;
    const d = `${loaderData?.title ?? "This section"} in your CRM readiness portal.`;
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }] };
  },
  component: Section,
});

function Section() {
  const { title, slug } = Route.useLoaderData();
  return (
    <>
      <PageHeader title={title} />
      {slug === "connection" ? (
        <Connection />
      ) : (
        <Panel className="py-16 text-center">
          <p className="text-base font-medium">Nothing here yet</p>
        </Panel>
      )}
    </>
  );
}

function Connection() {
  const { workspaceId } = Route.useParams();
  const { data: ws, isPending, error } = useQuery(workspaceQuery(workspaceId));
  if (isPending) return <Panel><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>;
  if (error || !ws) return <Panel><p role="alert" className="text-sm text-destructive">Could not load connection details.</p></Panel>;
  return (
    <Panel>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div><dt className="text-sm text-muted-foreground">CRM</dt><dd className="mt-1 font-medium">{crmLabel(ws.crm_type)}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Data region</dt><dd className="mt-1 font-mono">{ws.data_region ?? "—"}</dd></div>
        <div><dt className="text-sm text-muted-foreground">DPA signed</dt><dd className="mt-1 font-mono">{ws.dpa_signed_at ? formatDate(ws.dpa_signed_at) : "Not signed yet"}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Connection</dt><dd className="mt-1 font-medium">Not connected yet</dd></div>
      </dl>
    </Panel>
  );
}
