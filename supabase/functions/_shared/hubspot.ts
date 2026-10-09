// HubSpot OAuth constants. Keep the scope list in sync with hubspot-app/src/app/app-hsmeta.json.
export const HUBSPOT_SCOPES = [
  "oauth",
  "crm.objects.contacts.read",
  "crm.objects.companies.read",
  "crm.objects.deals.read",
  "crm.objects.tickets.read",
  "crm.objects.owners.read",
  "crm.schemas.contacts.read",
  "crm.schemas.companies.read",
  "crm.schemas.deals.read",
];

export const HUBSPOT_AUTHORIZE_URL = "https://app.hubspot.com/oauth/authorize";
export const HUBSPOT_TOKEN_URL = "https://api.hubapi.com/oauth/v3/token";
export const HUBSPOT_INTROSPECT_URL = "https://api.hubapi.com/oauth/v3/token/introspect";
// Revocation moved from DELETE /oauth/v1/refresh-tokens/{token} to this POST (form body).
export const HUBSPOT_REVOKE_URL = "https://api.hubapi.com/oauth/2026-03/token/revoke";

export function redirectUri() {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/oauth-callback`;
}
