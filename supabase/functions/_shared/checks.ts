// The 5 core checks, run in memory on one page of records. Output: counts, up to 10 record IDs,
// numeric details and duplicate match keys. Never return or log field values.
import { type CrmRecord, foldText, normaliseCompanyName, normaliseDomain, sha256Hex } from "./crm.ts";

export const OBJECTS = ["contacts", "companies", "deals", "tickets"] as const;
export type CrmObject = (typeof OBJECTS)[number];

export const PROPERTIES: Record<CrmObject, string[]> = {
  contacts: ["email", "firstname", "lastname", "company", "lifecyclestage", "hubspot_owner_id", "phone", "hs_lastmodifieddate"],
  companies: ["name", "domain", "industry", "lifecyclestage", "hubspot_owner_id", "phone", "hs_lastmodifieddate"],
  deals: ["dealname", "amount", "closedate", "dealstage", "hubspot_owner_id", "hs_is_closed", "notes_last_updated", "hs_lastmodifieddate"],
  tickets: ["subject", "hs_pipeline_stage", "hs_ticket_category", "hubspot_owner_id", "hs_lastmodifieddate"],
};

export type CheckConfig = { check_id: string; enabled: boolean; params: Record<string, unknown> };

export type CheckOutput = {
  check_id: string;
  affected: number;
  total: number;
  sampleIds: string[];
  details: Record<string, number>;
};

export type DupKey = { key_type: "email_hash" | "domain_hash" | "name_norm" | "person_key"; key_value: string; record_id: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9 ()\-.]{7,20}$/;
const DAY_MS = 86_400_000;

const isEmpty = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");
const take10 = (ids: string[]) => ids.slice(0, 10);

function addSample(list: string[], id: string) {
  if (list.length < 10) list.push(id);
}

export async function runChecks(
  object: CrmObject,
  records: CrmRecord[],
  configs: Map<string, CheckConfig>,
  now = Date.now(),
): Promise<{ results: CheckOutput[]; dupKeys: DupKey[] }> {
  const results: CheckOutput[] = [];
  const dupKeys: DupKey[] = [];
  const on = (id: string) => configs.get(id)?.enabled === true;

  // 1. duplicates: match keys only; finalize_scan does the matching across all pages.
  if (on("duplicates")) {
    for (const r of records) {
      const p = r.properties;
      if (object === "contacts") {
        if (!isEmpty(p.email)) {
          dupKeys.push({ key_type: "email_hash", key_value: await sha256Hex(p.email!.trim().toLowerCase()), record_id: r.id });
        }
        if (!isEmpty(p.firstname) && !isEmpty(p.lastname) && !isEmpty(p.company)) {
          const person = `${foldText(p.firstname!)} ${foldText(p.lastname!)}|${normaliseCompanyName(p.company!)}`;
          dupKeys.push({ key_type: "person_key", key_value: await sha256Hex(person), record_id: r.id });
        }
      } else if (object === "companies") {
        if (!isEmpty(p.domain)) {
          const d = normaliseDomain(p.domain!);
          if (d) dupKeys.push({ key_type: "domain_hash", key_value: await sha256Hex(d), record_id: r.id });
        }
        if (!isEmpty(p.name)) {
          const n = normaliseCompanyName(p.name!);
          if (n) dupKeys.push({ key_type: "name_norm", key_value: n, record_id: r.id });
        }
      }
    }
  }

  // 2. completeness: empty (record, field) pairs for the fields agents need.
  if (on("completeness")) {
    const fields = ((configs.get("completeness")!.params.hubspot as Record<string, string[]> | undefined)?.[object]) ?? [];
    if (fields.length) {
      const missing: Record<string, number> = Object.fromEntries(fields.map((f) => [f, 0]));
      const sample: string[] = [];
      let affected = 0;
      for (const r of records) {
        let any = false;
        for (const f of fields) {
          if (isEmpty(r.properties[f])) {
            missing[f]++;
            affected++;
            any = true;
          }
        }
        if (any) addSample(sample, r.id);
      }
      results.push({ check_id: "completeness", affected, total: records.length * fields.length, sampleIds: sample, details: missing });
    }
  }

  // 3. staleness: not modified in N days.
  if (on("staleness")) {
    const days = Number(configs.get("staleness")!.params.days ?? 365);
    const cutoff = now - days * DAY_MS;
    const sample: string[] = [];
    let affected = 0;
    for (const r of records) {
      const t = Date.parse(r.properties.hs_lastmodifieddate ?? "");
      if (Number.isFinite(t) && t < cutoff) {
        affected++;
        addSample(sample, r.id);
      }
    }
    results.push({ check_id: "staleness", affected, total: records.length, sampleIds: sample, details: {} });
  }

  // 4. consistency: invalid email (contacts) and phone (contacts, companies) formats.
  if (on("consistency") && (object === "contacts" || object === "companies")) {
    const sample: string[] = [];
    let total = 0, badEmail = 0, badPhone = 0;
    for (const r of records) {
      const p = r.properties;
      let bad = false;
      if (object === "contacts" && !isEmpty(p.email)) {
        total++;
        if (!EMAIL_RE.test(p.email!.trim())) { badEmail++; bad = true; }
      }
      if (!isEmpty(p.phone)) {
        total++;
        if (!PHONE_RE.test(p.phone!.trim())) { badPhone++; bad = true; }
      }
      if (bad) addSample(sample, r.id);
    }
    results.push({
      check_id: "consistency", affected: badEmail + badPhone, total, sampleIds: sample,
      details: object === "contacts" ? { invalid_email: badEmail, invalid_phone: badPhone } : { invalid_phone: badPhone },
    });
  }

  // 5. ownership & activity ("adoption"): no owner; for deals also open deals with no activity in
  // N days (never = inactive). Contacts only count from the configured lifecycle stages onwards.
  if (on("adoption")) {
    const params = configs.get("adoption")!.params;
    const activityDays = Number(params.activity_days ?? 90);
    const cutoff = now - activityDays * DAY_MS;
    const ownerStages = Array.isArray(params.contact_owner_stages) ? params.contact_owner_stages as string[] : null;
    const inScope = object === "contacts" && ownerStages
      ? records.filter((r) => ownerStages.includes((r.properties.lifecyclestage ?? "").trim().toLowerCase()))
      : records;
    const sample: string[] = [];
    let affected = 0, noOwner = 0, inactiveOpen = 0;
    for (const r of inScope) {
      const p = r.properties;
      const missingOwner = isEmpty(p.hubspot_owner_id);
      let inactive = false;
      if (object === "deals" && p.hs_is_closed !== "true") {
        const t = Date.parse(p.notes_last_updated ?? "");
        inactive = !Number.isFinite(t) || t < cutoff;
      }
      if (missingOwner) noOwner++;
      if (inactive) inactiveOpen++;
      if (missingOwner || inactive) {
        affected++;
        addSample(sample, r.id);
      }
    }
    results.push({
      check_id: "adoption", affected, total: inScope.length, sampleIds: sample,
      details: object === "deals" ? { no_owner: noOwner, inactive_open_deals: inactiveOpen } : { no_owner: noOwner },
    });
  }

  return { results: results.map((r) => ({ ...r, sampleIds: take10(r.sampleIds) })), dupKeys };
}
