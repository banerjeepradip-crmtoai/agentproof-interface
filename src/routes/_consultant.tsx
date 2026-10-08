import { createFileRoute } from "@tanstack/react-router";
import { ConsultantLayout } from "@/components/consultant-layout";

export const Route = createFileRoute("/_consultant")({
  component: ConsultantLayout,
});
