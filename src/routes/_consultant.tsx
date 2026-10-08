import { createFileRoute } from "@tanstack/react-router";
import { ConsultantLayout } from "@/components/consultant-layout";
import { RequireConsultant } from "@/components/auth-guards";

export const Route = createFileRoute("/_consultant")({
  ssr: false,
  component: () => (
    <RequireConsultant>
      <ConsultantLayout />
    </RequireConsultant>
  ),
});
