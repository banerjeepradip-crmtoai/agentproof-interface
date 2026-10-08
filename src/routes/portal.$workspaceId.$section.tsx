import { createFileRoute, notFound } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/agentproof";
import { ConnectionCard } from "@/components/connection-card";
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
  return <ConnectionCard workspaceId={workspaceId} />;
}
