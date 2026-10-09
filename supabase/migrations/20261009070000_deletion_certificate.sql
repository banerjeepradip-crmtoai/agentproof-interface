-- AgentProof: deletion certificates for "Disconnect and delete all data".
-- Written only by the crm-disconnect Edge Function (service role). Readable by the consultant and
-- the workspace's members. Never updated or deleted from the app: it is the client's proof.
-- workspace_id is kept as a plain reference (on delete set null) so the certificate outlives the
-- workspace; client_name is copied for the same reason.

create table public.deletion_certificate (
  id                  uuid primary key default gen_random_uuid(),
  workspace_id        uuid references public.workspace (id) on delete set null,
  client_name         text not null,
  crm_type            public.crm_type not null,
  portal_id           text,
  requested_by        uuid references auth.users (id) on delete set null,
  requested_role      text not null check (requested_role in ('consultant', 'client_admin')),
  crm_access_revoked  boolean not null,          -- HubSpot confirmed the token revocation
  deleted             jsonb not null default '{}'::jsonb,  -- row counts per data type, numbers only
  retained            jsonb not null default '[]'::jsonb,  -- what is kept and why (plain text)
  issued_at           timestamptz not null default now()
);
create index deletion_certificate_workspace_idx on public.deletion_certificate (workspace_id);

alter table public.deletion_certificate enable row level security;

create policy "deletion_certificate: read" on public.deletion_certificate
  for select to authenticated
  using ((select private.is_consultant()) or private.can_read(workspace_id));

revoke insert, update, delete, truncate on public.deletion_certificate from anon, authenticated;
grant select on public.deletion_certificate to authenticated;
