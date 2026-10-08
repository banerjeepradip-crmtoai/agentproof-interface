import { createFileRoute, notFound } from "@tanstack/react-router";
import { ComingSoon } from "@/components/agentproof";
import { consultantSections } from "@/components/consultant-layout";

export const Route = createFileRoute("/_consultant/w/$id/$section")({
  loader: ({ params }) => {
    const s = consultantSections.find((x) => x.slug === params.section);
    if (!s) throw notFound();
    return { title: s.title };
  },
  head: ({ loaderData }) => {
    const t = `${loaderData?.title ?? "Section"} — AgentProof`;
    const d = `${loaderData?.title ?? "This section"} for this CRM workspace.`;
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }] };
  },
  component: () => <ComingSoon title={Route.useLoaderData().title} />,
});
