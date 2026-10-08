import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AgentProof — CRM AI-readiness" },
      { name: "description", content: "AgentProof scores CRM data quality so built-in AI agents work." },
      { property: "og:title", content: "AgentProof — CRM AI-readiness" },
      { property: "og:description", content: "AgentProof scores CRM data quality so built-in AI agents work." },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/login" });
  },
});
