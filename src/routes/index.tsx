import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/auth-guards";
import { HomeRedirect } from "@/components/home-redirect";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "AgentProof — CRM AI-readiness" },
      { name: "description", content: "AgentProof scores CRM data quality so built-in AI agents work." },
      { property: "og:title", content: "AgentProof — CRM AI-readiness" },
      { property: "og:description", content: "AgentProof scores CRM data quality so built-in AI agents work." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <HomeRedirect />
    </RequireAuth>
  ),
});
