// CRM connector interface + HubSpot implementation. Records live in memory for one page only.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HUBSPOT_TOKEN_URL } from "./hubspot.ts";

export type CrmRecord = { id: string; properties: Record<string, string | null | undefined> };
export type CrmPage = { records: CrmRecord[]; nextAfter?: string };

export interface CrmConnector {
  listObjects(object: string, properties: string[], after?: string | null): Promise<CrmPage>;
}

export class RateLimited extends Error {
  constructor(public retryAfterSeconds: number) {
    super("rate limited");
  }
}

export class CrmError extends Error {}

type CachedToken = { accessToken: string; expiresAt: number };
const tokenCache = new Map<string, CachedToken>();

async function hubspotAccessToken(admin: SupabaseClient, connectionId: string, force = false): Promise<string> {
  const cached = tokenCache.get(connectionId);
  if (!force && cached && cached.expiresAt > Date.now() + 60_000) return cached.accessToken;

  const { data: refreshToken, error } = await admin.rpc("read_crm_token", { p_connection_id: connectionId });
  if (error || !refreshToken) throw new CrmError("CRM connection is missing or revoked");

  const res = await fetch(HUBSPOT_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken as string,
      client_id: Deno.env.get("HUBSPOT_CLIENT_ID")!,
      client_secret: Deno.env.get("HUBSPOT_CLIENT_SECRET")!,
    }),
  });
  if (!res.ok) throw new CrmError(`HubSpot token refresh failed (${res.status})`);
  const t = await res.json() as { access_token: string; refresh_token?: string; expires_in: number };

  if (t.refresh_token && t.refresh_token !== refreshToken) {
    await admin.rpc("store_crm_token", { p_connection_id: connectionId, p_refresh_token: t.refresh_token });
  }
  tokenCache.set(connectionId, { accessToken: t.access_token, expiresAt: Date.now() + t.expires_in * 1000 });
  return t.access_token;
}

export class HubSpotConnector implements CrmConnector {
  constructor(private admin: SupabaseClient, private connectionId: string) {}

  async listObjects(object: string, properties: string[], after?: string | null): Promise<CrmPage> {
    const params = new URLSearchParams({ limit: "100", archived: "false", properties: properties.join(",") });
    if (after) params.set("after", after);
    const url = `https://api.hubapi.com/crm/v3/objects/${object}?${params.toString()}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await hubspotAccessToken(this.admin, this.connectionId, attempt > 0);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401 && attempt === 0) continue; // token expired early: refresh once
      if (res.status === 429) {
        const ra = Number(res.headers.get("Retry-After"));
        throw new RateLimited(Number.isFinite(ra) && ra > 0 ? ra : 10);
      }
      if (!res.ok) throw new CrmError(`HubSpot ${object} read failed (${res.status})`);
      const body = await res.json() as {
        results: { id: string; properties: Record<string, string | null> }[];
        paging?: { next?: { after?: string } };
      };
      return {
        records: body.results.map((r) => ({ id: r.id, properties: r.properties ?? {} })),
        nextAfter: body.paging?.next?.after,
      };
    }
    throw new CrmError(`HubSpot ${object} read failed (401)`);
  }
}

// ---------- normalisation helpers (never log their input) ----------

const LEGAL_SUFFIXES = new Set(["bv", "ab", "ltd", "limited", "gmbh", "as", "asa", "oy", "oyj", "aps", "inc", "llc", "sa", "srl", "plc"]);
const EXTRA_FOLD: Record<string, string> = { "ø": "o", "æ": "ae", "ß": "ss", "đ": "d", "ł": "l", "þ": "th" };

export function foldText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[øæßđłþ]/g, (c) => EXTRA_FOLD[c] ?? c)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/b\.v\./g, "bv")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normaliseCompanyName(name: string): string {
  return foldText(name).split(" ").filter((t) => t && !LEGAL_SUFFIXES.has(t)).join(" ");
}

export function normaliseDomain(domain: string): string {
  return domain.trim().toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.$/, "");
}

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
