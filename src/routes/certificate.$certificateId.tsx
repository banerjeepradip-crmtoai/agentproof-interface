import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { LogoMark, Panel } from "@/components/agentproof";
import { FullPageLoading, RequireAuth } from "@/components/auth-guards";
import { Button } from "@/components/ui/button";
import { getSupabase } from "@/integrations/supabase/client";
import { crmLabel } from "@/lib/workspaces";

export const Route = createFileRoute("/certificate/$certificateId")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Data deletion certificate — AgentProof" },
      { name: "description", content: "Confirmation that AgentProof deleted the data it held for a client." },
      { property: "og:title", content: "Data deletion certificate — AgentProof" },
      { property: "og:description", content: "Confirmation that AgentProof deleted the data it held for a client." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <CertificatePage />
    </RequireAuth>
  ),
});

const LABELS: Record<string, string> = {
  scans: "Scans",
  check_results: "Check results (scores, counts, example record IDs)",
  alerts: "Alerts",
  reports: "Reports",
  report_files: "Report files (PDF)",
  agent_test_runs: "Agent test runs",
  agent_tests: "Agent tests",
  agents: "Agent records",
  change_sets: "Change sets",
  changes: "Change records (before/after values)",
};

function formatUtc(iso: string) {
  return new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function CertificatePage() {
  const { certificateId } = Route.useParams();
  const q = useQuery({
    queryKey: ["deletion-certificate", certificateId],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("deletion_certificate")
        .select("*")
        .eq("id", certificateId)
        .maybeSingle();
      if (error) throw new Error("Could not load the certificate.");
      return data;
    },
  });

  if (q.isPending) return <FullPageLoading />;
  if (q.error || !q.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Panel className="max-w-sm p-6 text-center">
          <p role="alert" className="font-medium">Certificate not found</p>
          <p className="mt-1 text-sm text-muted-foreground">It doesn't exist, or you don't have access to it.</p>
          <Button asChild variant="outline" className="mt-4"><Link to="/">Back</Link></Button>
        </Panel>
      </div>
    );
  }

  const c = q.data;
  const deleted = (c.deleted ?? {}) as Record<string, number>;
  const retained = (Array.isArray(c.retained) ? c.retained : []) as string[];

  return (
    <div className="min-h-screen bg-background px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Button asChild variant="ghost"><Link to="/">← Back</Link></Button>
          <Button onClick={() => window.print()}><Printer aria-hidden="true" /> Print or save as PDF</Button>
        </div>

        <Panel className="p-8 print:border-0 print:shadow-none">
          <div className="flex items-start justify-between gap-4">
            <LogoMark />
            <p className="text-right text-xs text-muted-foreground">
              Certificate ID<br /><span className="font-mono text-foreground">{c.id}</span>
            </p>
          </div>

          <h1 className="mt-8 text-2xl font-semibold tracking-tight">Data deletion certificate</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Issued automatically by AgentProof (InsightBridge Consulting) at the moment the deletion was carried out. It cannot be edited.
          </p>

          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-sm text-muted-foreground">Client</dt><dd className="mt-1 font-medium">{c.client_name}</dd></div>
            <div><dt className="text-sm text-muted-foreground">Issued</dt><dd className="mt-1 font-mono">{formatUtc(c.issued_at)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">CRM</dt><dd className="mt-1 font-medium">{crmLabel(c.crm_type)}{c.portal_id && <> · portal <span className="font-mono">{c.portal_id}</span></>}</dd></div>
            <div><dt className="text-sm text-muted-foreground">Requested by</dt><dd className="mt-1 font-medium">{c.requested_role === "consultant" ? "InsightBridge consultant" : "Client administrator"}</dd></div>
          </dl>

          <h2 className="mt-8 font-semibold break-after-avoid">1. CRM access</h2>
          <p className="mt-2 text-sm">
            {c.crm_access_revoked
              ? "AgentProof's access to the CRM was revoked and the stored access key was deleted. AgentProof can no longer read any data from this CRM."
              : "The stored access key was deleted, so AgentProof can no longer read data. The CRM did not confirm the revocation."}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            HubSpot may still list AgentProof as an installed app until it is uninstalled there. To remove it from the list, go to
            Settings → Integrations → Connected apps in HubSpot and choose Uninstall.
          </p>

          <h2 className="mt-8 font-semibold break-after-avoid">2. Data deleted</h2>
          <table className="mt-2 w-full text-sm">
            <tbody className="divide-y divide-border">
              {Object.entries(LABELS).map(([k, label]) => (
                <tr key={k}>
                  <td className="py-2">{label}</td>
                  <td className="py-2 text-right font-mono">{(deleted[k] ?? 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">
            Deleted data may remain in the hosting provider's encrypted database backups (Supabase, Frankfurt, EU) until those backups expire automatically.
          </p>

          <h2 className="mt-8 font-semibold break-after-avoid">3. Kept, and why</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {retained.map((r) => <li key={r}>{r}</li>)}
          </ul>

          <h2 className="mt-8 font-semibold break-after-avoid">4. Never stored</h2>
          <p className="mt-2 text-sm">
            AgentProof never stored full CRM records (names, email addresses, phone numbers, deal values or notes). It processed records
            in memory during scans and kept only scores, counts and up to 10 record IDs per issue.
          </p>

          <p className="mt-10 border-t border-border pt-4 text-xs text-muted-foreground">
            AgentProof · InsightBridge Consulting · Data hosted and processed in the EU (Frankfurt, Germany)
          </p>
        </Panel>
      </div>
    </div>
  );
}
