// Static placeholder data until the real backend is connected.
export type Severity = "high" | "medium" | "low";

export interface Workspace {
  id: string;
  client: string;
  crm: "HubSpot" | "Zoho";
  score: number;
  openIssues: number;
  lastScan: string;
}

export interface CheckResult {
  id: string;
  check: string;
  object: string;
  severity: Severity;
  affected: number;
  total: number;
  detail: string;
}

export const workspaces: Workspace[] = [
  { id: "ws_northwind", client: "Northwind Logistics", crm: "HubSpot", score: 72, openIssues: 14, lastScan: "2026-10-06" },
  { id: "ws_alder", client: "Alder & Finch Ltd", crm: "Zoho", score: 58, openIssues: 23, lastScan: "2026-10-04" },
  { id: "ws_meridian", client: "Meridian Health Partners", crm: "HubSpot", score: 86, openIssues: 5, lastScan: "2026-10-07" },
];

export const checkResults: CheckResult[] = [
  { id: "cr_0142", check: "Contacts missing lifecycle stage", object: "Contacts", severity: "high", affected: 3412, total: 18240, detail: "Agents cannot route or prioritise contacts without a lifecycle stage." },
  { id: "cr_0143", check: "Duplicate companies by domain", object: "Companies", severity: "high", affected: 611, total: 4902, detail: "Duplicates split activity history and confuse summarisation agents." },
  { id: "cr_0151", check: "Deals with no associated contact", object: "Deals", severity: "medium", affected: 208, total: 2310, detail: "Deal agents need at least one contact to draft follow-ups." },
  { id: "cr_0156", check: "Free-text industry values", object: "Companies", severity: "medium", affected: 1290, total: 4902, detail: "Non-standard industry values reduce segmentation accuracy." },
  { id: "cr_0160", check: "Stale owner assignments", object: "Contacts", severity: "low", affected: 97, total: 18240, detail: "Records owned by deactivated users." },
];

export const getWorkspace = (id: string) => workspaces.find((w) => w.id === id) ?? workspaces[0]!;
export const getCheckResult = (id: string) => checkResults.find((c) => c.id === id);
