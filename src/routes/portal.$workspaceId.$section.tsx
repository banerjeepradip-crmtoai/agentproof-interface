import { createFileRoute, notFound } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/agentproof";
import { portalSections } from "./portal.$workspaceId";

export const Route = createFileRoute("/portal/$workspaceId/$section")({
  loader: ({ params }) => {
    const s = portalSections.find((x) => x.slug === params.section);
    if (!s) throw notFound();
    return { title: s.title };
  },
  head: ({ loaderData }) => {
    const t = `${loaderData?.title ?? "Section"} — Client portal`;
    const d = `${loaderData?.title ?? "This section"} in your CRM readiness portal.`;
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }] };
  },
  component: Section,
});

function Section() {
  const { title } = Route.useLoaderData();
  return (
    <>
      <PageHeader title={title} />
      <Panel className="py-16 text-center">
        <p className="text-base font-medium">Nothing here yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Your consultant will share {title.toLowerCase()} here.</p>
      </Panel>
    </>
  );
}
