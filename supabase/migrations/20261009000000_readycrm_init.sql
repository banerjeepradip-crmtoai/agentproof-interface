-- ReadyCRM: initial schema (milestone 1)
-- Target: InsightBridge-owned Supabase project in an EU region (see HOSTING-DECISION.md).
-- Run once in the Supabase SQL editor, or with `supabase db push`.
--
-- Design rules enforced here:
--   * Every table has Row-Level Security. Consultants see all workspaces; client users see only their own.
--   * Full CRM records are never stored: only counts, scores, record IDs and the change log.
--   * No CRM connection without a signed DPA (trigger on public.connection).
--   * OAuth refresh tokens live in Supabase Vault and are readable only by the service role.
--   * Check weights and thresholds live in tables, not code.

-- ---------------------------------------------------------------------------
-- Extensions and schemas
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgmq;
create extension if not exists pg_cron;

create schema if not exists private;  -- helper functions, not exposed through the API
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.crm_type          as enum ('hubspot', 'zoho');
create type public.member_role       as enum ('client_admin', 'client_viewer');
create type public.workspace_plan    as enum ('snapshot', 'audit', 'sprint', 'monitoring');
create type public.workspace_status  as enum ('active', 'paused', 'closed');
create type public.scan_type         as enum ('snapshot', 'audit', 'monthly');
create type public.scan_status       as enum ('queued', 'running', 'done', 'failed');
create type public.severity          as enum ('high', 'medium', 'low');
create type public.change_set_status as enum ('draft', 'proposed', 'approved', 'rejected', 'applied', 'reverted');

-- ---------------------------------------------------------------------------
-- People and workspaces
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text,
  is_consultant boolean not null default false,
  created_at    timestamptz not null default now()
);

create table public.workspace (
  id                       uuid primary key default gen_random_uuid(),
  client_name              text not null,
  country                  text,
  crm_type                 public.crm_type not null,
  data_region              text,                         -- set at connect, e.g. 'eu1' or 'zoho.eu'
  plan                     public.workspace_plan not null default 'snapshot',
  status                   public.workspace_status not null default 'active',
  dpa_signed_at            timestamptz,                  -- connect is blocked until this is set
  monthly_test_credit_cap  integer,                      -- HubSpot credits for agent tests (Step 3)
  next_scan_at             timestamptz,
  created_by               uuid references auth.users (id),
  created_at               timestamptz not null default now()
);

create table public.workspace_member (
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         public.member_role not null,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_member_user_idx on public.workspace_member (user_id);

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------
create function private.is_consultant() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_consultant from public.profiles p where p.id = (select auth.uid())), false);
$$;

create function private.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_member m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create function private.is_client_admin(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_member m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = 'client_admin'
  );
$$;

create function private.can_read(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_consultant() or private.is_member(ws);
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_consultant(), private.is_member(uuid),
  private.is_client_admin(uuid), private.can_read(uuid) to authenticated, service_role;

-- New sign-ups get a profile row. Consultant status is granted by SQL, never by the user.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- CRM connections (tokens in Vault)
-- ---------------------------------------------------------------------------
create table public.connection (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspace (id) on delete cascade,
  crm_type        public.crm_type not null,
  portal_id       text,                      -- HubSpot hub ID or Zoho org ID
  data_region     text,
  api_domain      text,                      -- e.g. https://www.zohoapis.eu
  scopes          text[] not null default '{}',
  access_mode     text not null default 'read' check (access_mode in ('read', 'write')),
  vault_secret_id uuid,
  connected_at    timestamptz not null default now(),
  revoked_at      timestamptz
);
create unique index connection_one_active_idx on public.connection (workspace_id) where revoked_at is null;

create function private.require_dpa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.workspace w where w.id = new.workspace_id and w.dpa_signed_at is not null
  ) then
    raise exception 'DPA not signed for workspace %', new.workspace_id using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger connection_requires_dpa
  before insert on public.connection
  for each row execute function private.require_dpa();

-- Short-lived OAuth state (service role only).
create table public.oauth_state (
  state        text primary key,
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  crm_type     public.crm_type not null,
  access_mode  text not null default 'read' check (access_mode in ('read', 'write')),
  code_verifier text,
  created_by   uuid references auth.users (id),
  created_at   timestamptz not null default now()
);

-- Token functions: callable by the service role (Edge Functions) only.
create function public.store_crm_token(p_connection_id uuid, p_refresh_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_old uuid;
  v_new uuid;
begin
  select c.vault_secret_id into v_old from public.connection c where c.id = p_connection_id;
  if v_old is not null then
    perform vault.update_secret(v_old, p_refresh_token);
    return v_old;
  end if;
  v_new := vault.create_secret(p_refresh_token, 'crm_token_' || p_connection_id::text, 'CRM OAuth refresh token');
  update public.connection set vault_secret_id = v_new where id = p_connection_id;
  return v_new;
end;
$$;

create function public.read_crm_token(p_connection_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret
  from vault.decrypted_secrets s
  join public.connection c on c.vault_secret_id = s.id
  where c.id = p_connection_id and c.revoked_at is null;
$$;

create function public.delete_crm_token(p_connection_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_secret uuid;
begin
  select c.vault_secret_id into v_secret from public.connection c where c.id = p_connection_id;
  update public.connection
     set vault_secret_id = null, revoked_at = coalesce(revoked_at, now())
   where id = p_connection_id;
  if v_secret is not null then
    delete from vault.secrets where id = v_secret;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scoring config (weights and thresholds in data, not code)
-- ---------------------------------------------------------------------------
create table public.check_config (
  check_id            text primary key,
  name                text not null,
  description         text,
  enabled             boolean not null default true,
  -- score below "high" => high severity; below "medium" => medium; otherwise low
  severity_thresholds jsonb not null default '{"high": 0.6, "medium": 0.8}'::jsonb,
  -- per-CRM parameters, e.g. {"hubspot": {...}, "zoho": {...}}
  params              jsonb not null default '{}'::jsonb
);

create table public.weight_profile (
  id   text primary key,
  name text not null
);

create table public.check_weight (
  profile_id text not null references public.weight_profile (id) on delete cascade,
  check_id   text not null references public.check_config (check_id) on delete cascade,
  weight     numeric not null default 1 check (weight >= 0),
  primary key (profile_id, check_id)
);

-- ---------------------------------------------------------------------------
-- Scans and results
-- ---------------------------------------------------------------------------
create table public.scan (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspace (id) on delete cascade,
  type            public.scan_type not null,
  status          public.scan_status not null default 'queued',
  pending_objects integer not null default 0,    -- objects still being read; 0 => finalise
  overall_score   numeric(5, 1),
  error           text,
  started_at      timestamptz,
  finished_at     timestamptz,
  created_by      uuid references auth.users (id),
  created_at      timestamptz not null default now()
);
create index scan_workspace_idx on public.scan (workspace_id, created_at desc);

create table public.check_result (
  id                uuid primary key default gen_random_uuid(),
  scan_id           uuid not null references public.scan (id) on delete cascade,
  workspace_id      uuid not null references public.workspace (id) on delete cascade,
  check_id          text not null references public.check_config (check_id),
  object            text not null,                       -- contacts, companies, deals, tickets
  affected_count    bigint not null default 0,
  total_count       bigint not null default 0,
  score             numeric(5, 4),                       -- 0..1, set when the scan is finalised
  severity          public.severity,
  sample_record_ids text[] not null default '{}',        -- at most 10, IDs only
  details           jsonb not null default '{}'::jsonb,  -- numeric counters only, e.g. missing count per field
  unique (scan_id, check_id, object)
);
create index check_result_workspace_idx on public.check_result (workspace_id);

-- Match keys for duplicate detection across chunks. Emails arrive hashed (SHA-256),
-- company names normalised. Deleted when the scan is finalised. Service role only.
create table public.scan_dup_key (
  scan_id   uuid not null references public.scan (id) on delete cascade,
  object    text not null,
  key_type  text not null check (key_type in ('email_hash', 'domain_hash', 'name_norm')),
  key_value text not null,
  record_id text not null,
  primary key (scan_id, object, key_type, record_id)
);
create index scan_dup_key_lookup_idx on public.scan_dup_key (scan_id, object, key_type, key_value);

-- ---------------------------------------------------------------------------
-- Agents and tests
-- ---------------------------------------------------------------------------
create table public.agent (
  id                 uuid primary key default gen_random_uuid(),
  workspace_id       uuid not null references public.workspace (id) on delete cascade,
  vendor_agent_name  text not null,
  purpose            text,
  owner              text,
  licensed           boolean not null default false,
  enabled            boolean not null default false,
  depends_on_fields  text[] not null default '{}',
  weight_profile_id  text references public.weight_profile (id),
  pass_threshold     numeric(4, 3) not null default 0.85,
  inventory_source   text not null default 'manual',
  confirmed_at       timestamptz,
  created_at         timestamptz not null default now()
);
create index agent_workspace_idx on public.agent (workspace_id);

create table public.agent_test (
  id           uuid primary key default gen_random_uuid(),
  agent_id     uuid not null references public.agent (id) on delete cascade,
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  name         text not null,
  input        text not null,
  expected     text not null,
  created_at   timestamptz not null default now()
);
create index agent_test_agent_idx on public.agent_test (agent_id);

create table public.agent_test_run (
  id            uuid primary key default gen_random_uuid(),
  agent_test_id uuid not null references public.agent_test (id) on delete cascade,
  workspace_id  uuid not null references public.workspace (id) on delete cascade,
  run_batch     uuid not null,
  output        text,
  passed        boolean not null,
  credits_used  numeric,
  run_at        timestamptz not null default now()
);
create index agent_test_run_workspace_idx on public.agent_test_run (workspace_id, run_at desc);

-- ---------------------------------------------------------------------------
-- Step 2 change sets
-- ---------------------------------------------------------------------------
create table public.change_set (
  id                 uuid primary key default gen_random_uuid(),
  workspace_id       uuid not null references public.workspace (id) on delete cascade,
  title              text not null,
  description        text,
  status             public.change_set_status not null default 'draft',
  environment        text not null default 'sandbox' check (environment in ('sandbox', 'production')),
  one_way            boolean not null default false,     -- true when it contains merges
  created_by         uuid references auth.users (id),
  approved_by        uuid references auth.users (id),
  approved_at        timestamptz,
  applied_at         timestamptz,
  reverted_at        timestamptz,
  delete_snapshot_at timestamptz,                        -- before/after values cleared after this date
  created_at         timestamptz not null default now()
);
create index change_set_workspace_idx on public.change_set (workspace_id);

create table public.change (
  id                   uuid primary key default gen_random_uuid(),
  change_set_id        uuid not null references public.change_set (id) on delete cascade,
  workspace_id         uuid not null references public.workspace (id) on delete cascade,
  object               text not null,
  record_id            text not null,
  field                text,
  merge_from_record_id text,
  before_value         text,
  after_value          text,
  applied_by           uuid references auth.users (id),
  applied_at           timestamptz,
  reverted_at          timestamptz
);
create index change_change_set_idx on public.change (change_set_id);

-- ---------------------------------------------------------------------------
-- Monitoring, compliance, reports, audit log
-- ---------------------------------------------------------------------------
create table public.alert (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  scan_id      uuid references public.scan (id) on delete cascade,
  metric       text not null,
  threshold    numeric not null,
  value        numeric not null,
  channel      text,
  sent_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index alert_workspace_idx on public.alert (workspace_id, created_at desc);

create table public.compliance_item (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  kind         text not null check (kind in ('chatbot_disclosure', 'ai_content_disclosure', 'ai_use_register', 'ai_literacy_session')),
  title        text not null,
  status       text not null default 'open' check (status in ('open', 'done', 'action_needed', 'not_applicable')),
  evidence     text,
  due_at       date,
  completed_at timestamptz,
  created_at   timestamptz not null default now()
);
create index compliance_item_workspace_idx on public.compliance_item (workspace_id);

create table public.report (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspace (id) on delete cascade,
  scan_id      uuid references public.scan (id) on delete cascade,
  kind         text not null check (kind in ('snapshot', 'audit', 'monthly')),
  storage_path text,                                     -- reports/<workspace_id>/<file>.pdf
  shared_with_client_at timestamptz,
  created_at   timestamptz not null default now()
);
create index report_workspace_idx on public.report (workspace_id);

create table public.audit_log (
  id           bigint generated always as identity primary key,
  workspace_id uuid references public.workspace (id) on delete set null,
  actor        text not null,                            -- 'system', 'consultant', 'client'
  actor_user   uuid references auth.users (id) on delete set null,
  action       text not null,                            -- e.g. 'scan.completed', 'change_set.approved'
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_log_workspace_idx on public.audit_log (workspace_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Scan engine functions (service role only)
-- ---------------------------------------------------------------------------

-- Add one chunk's counts to a check result. p_details values must be numbers; they are summed.
create function public.accumulate_check(
  p_scan_id uuid, p_check_id text, p_object text,
  p_affected bigint, p_total bigint,
  p_sample_ids text[] default '{}', p_details jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.check_result
    (scan_id, workspace_id, check_id, object, affected_count, total_count, sample_record_ids, details)
  select p_scan_id, s.workspace_id, p_check_id, p_object, p_affected, p_total,
         coalesce(p_sample_ids[1:10], '{}'), coalesce(p_details, '{}'::jsonb)
  from public.scan s where s.id = p_scan_id
  on conflict (scan_id, check_id, object) do update set
    affected_count    = public.check_result.affected_count + excluded.affected_count,
    total_count       = public.check_result.total_count + excluded.total_count,
    sample_record_ids = (public.check_result.sample_record_ids || excluded.sample_record_ids)[1:10],
    details = (
      select coalesce(jsonb_object_agg(t.k, t.v), '{}'::jsonb)
      from (
        select e.key as k, sum((e.value)::numeric) as v
        from (
          select * from jsonb_each(public.check_result.details)
          union all
          select * from jsonb_each(excluded.details)
        ) e
        group by e.key
      ) t
    );
end;
$$;

-- Weighted readiness score (0-100) for a scan and weight profile. Respects RLS for app users.
create function public.profile_score(p_scan_id uuid, p_profile text default 'overall') returns numeric
language sql stable set search_path = '' as $$
  with c as (
    select r.check_id,
           1 - sum(r.affected_count)::numeric / nullif(sum(r.total_count), 0) as s
    from public.check_result r
    where r.scan_id = p_scan_id
    group by r.check_id
  )
  select round(100 * sum(w.weight * coalesce(c.s, 1)) / nullif(sum(w.weight), 0), 1)
  from c
  join public.check_weight w on w.check_id = c.check_id and w.profile_id = p_profile;
$$;

-- Turn match keys into the duplicates result, score every check, set severities, clean up.
create function public.finalize_scan(p_scan_id uuid) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_ws      uuid;
  v_overall numeric;
begin
  select s.workspace_id into v_ws from public.scan s where s.id = p_scan_id;
  if v_ws is null then
    raise exception 'scan % not found', p_scan_id;
  end if;

  insert into public.check_result
    (scan_id, workspace_id, check_id, object, affected_count, total_count, sample_record_ids)
  select p_scan_id, v_ws, 'duplicates', d.object,
         count(distinct d.record_id) filter (where d.is_dup),
         count(distinct d.record_id),
         coalesce((array_agg(distinct d.record_id) filter (where d.is_dup))[1:10], '{}')
  from (
    select k.object, k.record_id,
      exists (
        select 1 from public.scan_dup_key o
        where o.scan_id = k.scan_id and o.object = k.object and o.key_type = k.key_type
          and o.record_id <> k.record_id
          and (
            o.key_value = k.key_value
            or (k.key_type = 'name_norm'
                and left(o.key_value, 3) = left(k.key_value, 3)          -- blocking keeps this cheap
                and extensions.similarity(o.key_value, k.key_value) >= 0.9)
          )
      ) as is_dup
    from public.scan_dup_key k
    where k.scan_id = p_scan_id
  ) d
  group by d.object
  on conflict (scan_id, check_id, object) do update set
    affected_count    = excluded.affected_count,
    total_count       = excluded.total_count,
    sample_record_ids = excluded.sample_record_ids;

  update public.check_result r
     set score = case when r.total_count = 0 then 1
                      else round(1 - r.affected_count::numeric / r.total_count, 4) end
   where r.scan_id = p_scan_id;

  update public.check_result r
     set severity = case
           when r.affected_count = 0 then null
           when r.score < (c.severity_thresholds ->> 'high')::numeric   then 'high'::public.severity
           when r.score < (c.severity_thresholds ->> 'medium')::numeric then 'medium'::public.severity
           else 'low'::public.severity
         end
    from public.check_config c
   where c.check_id = r.check_id and r.scan_id = p_scan_id;

  delete from public.scan_dup_key where scan_id = p_scan_id;

  v_overall := public.profile_score(p_scan_id, 'overall');

  update public.scan
     set status = 'done', finished_at = now(), overall_score = v_overall
   where id = p_scan_id;

  insert into public.audit_log (workspace_id, actor, action, details)
  values (v_ws, 'system', 'scan.completed', jsonb_build_object('scan_id', p_scan_id, 'overall_score', v_overall));

  return v_overall;
end;
$$;

-- Called by scan-runner when an object has no more pages. Finalises when all objects are done.
create function public.complete_scan_object(p_scan_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_left integer;
begin
  update public.scan set pending_objects = pending_objects - 1
   where id = p_scan_id
  returning pending_objects into v_left;
  if v_left is not null and v_left <= 0 then
    perform public.finalize_scan(p_scan_id);
    return true;
  end if;
  return false;
end;
$$;

-- Queue wrappers so Edge Functions can use pgmq through supabase-js rpc().
create function public.queue_send(p_msg jsonb, p_delay integer default 0) returns bigint
language sql security definer set search_path = '' as $$
  select pgmq.send('scan_chunks', p_msg, p_delay);
$$;

create function public.queue_read(p_qty integer default 1, p_vt integer default 120)
returns table (msg_id bigint, read_ct integer, message jsonb)
language sql security definer set search_path = '' as $$
  select r.msg_id, r.read_ct, r.message from pgmq.read('scan_chunks', p_vt, p_qty) r;
$$;

create function public.queue_archive(p_msg_id bigint) returns boolean
language sql security definer set search_path = '' as $$
  select pgmq.archive('scan_chunks', p_msg_id);
$$;

select pgmq.create('scan_chunks');

-- Lock the service-role functions down.
revoke execute on function
  public.store_crm_token(uuid, text),
  public.read_crm_token(uuid),
  public.delete_crm_token(uuid),
  public.accumulate_check(uuid, text, text, bigint, bigint, text[], jsonb),
  public.finalize_scan(uuid),
  public.complete_scan_object(uuid),
  public.queue_send(jsonb, integer),
  public.queue_read(integer, integer),
  public.queue_archive(bigint)
from public, anon, authenticated;

grant execute on function
  public.store_crm_token(uuid, text),
  public.read_crm_token(uuid),
  public.delete_crm_token(uuid),
  public.accumulate_check(uuid, text, text, bigint, bigint, text[], jsonb),
  public.finalize_scan(uuid),
  public.complete_scan_object(uuid),
  public.queue_send(jsonb, integer),
  public.queue_read(integer, integer),
  public.queue_archive(bigint)
to service_role;

revoke execute on function public.profile_score(uuid, text) from public, anon;
grant execute on function public.profile_score(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Client approval of a change set (only the workspace's client admin)
-- ---------------------------------------------------------------------------
create function public.decide_change_set(p_change_set_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ws     uuid;
  v_status public.change_set_status;
begin
  select cs.workspace_id, cs.status into v_ws, v_status
    from public.change_set cs where cs.id = p_change_set_id
    for update;
  if v_ws is null then
    raise exception 'change set not found';
  end if;
  if not private.is_client_admin(v_ws) then
    raise exception 'only the client admin can approve or reject';
  end if;
  if v_status <> 'proposed' then
    raise exception 'change set is %, not proposed', v_status;
  end if;

  update public.change_set
     set status = case when p_approve then 'approved' else 'rejected' end::public.change_set_status,
         approved_by = (select auth.uid()),
         approved_at = now()
   where id = p_change_set_id;

  insert into public.audit_log (workspace_id, actor, actor_user, action, details)
  values (v_ws, 'client', (select auth.uid()),
          case when p_approve then 'change_set.approved' else 'change_set.rejected' end,
          jsonb_build_object('change_set_id', p_change_set_id));
end;
$$;
revoke execute on function public.decide_change_set(uuid, boolean) from public, anon;
grant execute on function public.decide_change_set(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.workspace        enable row level security;
alter table public.workspace_member enable row level security;
alter table public.connection       enable row level security;
alter table public.oauth_state      enable row level security;
alter table public.check_config     enable row level security;
alter table public.weight_profile   enable row level security;
alter table public.check_weight     enable row level security;
alter table public.scan             enable row level security;
alter table public.check_result     enable row level security;
alter table public.scan_dup_key     enable row level security;
alter table public.agent            enable row level security;
alter table public.agent_test       enable row level security;
alter table public.agent_test_run   enable row level security;
alter table public.change_set       enable row level security;
alter table public.change           enable row level security;
alter table public.alert            enable row level security;
alter table public.compliance_item  enable row level security;
alter table public.report           enable row level security;
alter table public.audit_log        enable row level security;

-- Service-role-only tables: no policies, and no table grants for API roles.
revoke all on public.oauth_state, public.scan_dup_key from anon, authenticated;

-- profiles
create policy "profiles: read own or consultant" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_consultant()));
create policy "profiles: consultant manages" on public.profiles
  for update to authenticated
  using ((select private.is_consultant())) with check ((select private.is_consultant()));

-- workspace
create policy "workspace: read" on public.workspace
  for select to authenticated using (private.can_read(id));
create policy "workspace: consultant writes" on public.workspace
  for all to authenticated
  using ((select private.is_consultant())) with check ((select private.is_consultant()));

-- workspace_member
create policy "workspace_member: read own or consultant" on public.workspace_member
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_consultant()));
create policy "workspace_member: consultant writes" on public.workspace_member
  for all to authenticated
  using ((select private.is_consultant())) with check ((select private.is_consultant()));

-- connection: consultant and client admin can see it; only Edge Functions write it
create policy "connection: read" on public.connection
  for select to authenticated
  using ((select private.is_consultant()) or private.is_client_admin(workspace_id));

-- config tables: everyone signed in reads; consultant writes
create policy "check_config: read" on public.check_config for select to authenticated using (true);
create policy "check_config: consultant writes" on public.check_config for all to authenticated
  using ((select private.is_consultant())) with check ((select private.is_consultant()));
create policy "weight_profile: read" on public.weight_profile for select to authenticated using (true);
create policy "weight_profile: consultant writes" on public.weight_profile for all to authenticated
  using ((select private.is_consultant())) with check ((select private.is_consultant()));
create policy "check_weight: read" on public.check_weight for select to authenticated using (true);
create policy "check_weight: consultant writes" on public.check_weight for all to authenticated
  using ((select private.is_consultant())) with check ((select private.is_consultant()));

-- workspace-owned tables: members read, consultant writes
do $$
declare
  t text;
begin
  foreach t in array array[
    'scan', 'check_result', 'agent', 'agent_test', 'agent_test_run',
    'change_set', 'change', 'alert', 'compliance_item', 'report'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.can_read(workspace_id))',
      t || ': read', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select private.is_consultant())) with check ((select private.is_consultant()))',
      t || ': consultant writes', t);
  end loop;
end;
$$;

-- audit_log: consultant and client admin read; only functions and Edge Functions write
create policy "audit_log: read" on public.audit_log
  for select to authenticated
  using ((select private.is_consultant()) or private.is_client_admin(workspace_id));

-- ---------------------------------------------------------------------------
-- Report storage (private bucket, path = <workspace_id>/<file>)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('reports', 'reports', false)
on conflict (id) do nothing;

-- Safe cast: a path whose first folder isn't a workspace UUID is simply not readable.
create function private.can_read_report(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_folder text := (storage.foldername(p_name))[1];
begin
  if v_folder is null or v_folder !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return private.can_read(v_folder::uuid);
end;
$$;
revoke execute on function private.can_read_report(text) from public, anon;
grant execute on function private.can_read_report(text) to authenticated, service_role;

create policy "reports: workspace members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'reports' and private.can_read_report(name));

-- ---------------------------------------------------------------------------
-- Retention (daily)
-- ---------------------------------------------------------------------------
create function private.retention_sweep() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_snapshots integer;
begin
  -- Step 0: snapshot results deleted after 14 days
  delete from public.scan where type = 'snapshot' and created_at < now() - interval '14 days';
  get diagnostics v_snapshots = row_count;

  -- Leftover match keys from scans that never finished
  delete from public.scan_dup_key k using public.scan s
   where s.id = k.scan_id and s.created_at < now() - interval '1 day';

  -- Stale OAuth state
  delete from public.oauth_state where created_at < now() - interval '1 hour';

  -- Step 2: clear before/after values after the change set's deletion date (the log entry stays)
  update public.change c
     set before_value = null, after_value = null
    from public.change_set cs
   where cs.id = c.change_set_id
     and cs.delete_snapshot_at < now()
     and (c.before_value is not null or c.after_value is not null);

  insert into public.audit_log (actor, action, details)
  values ('system', 'retention.sweep', jsonb_build_object('snapshot_scans_deleted', v_snapshots));
end;
$$;
revoke execute on function private.retention_sweep() from public, anon, authenticated;

select cron.schedule('readycrm-retention-sweep', '15 2 * * *', 'select private.retention_sweep()');

-- ---------------------------------------------------------------------------
-- Seed: checks and weight profiles
-- ---------------------------------------------------------------------------
insert into public.check_config (check_id, name, description, enabled, params) values
  ('duplicates', 'Duplicates',
   'Contacts matched on email; companies on domain and similar name.', true, '{}'),
  ('completeness', 'Completeness',
   'Fill rate of the fields agents need.', true,
   '{"hubspot": {
       "contacts":  ["email", "firstname", "lastname", "lifecyclestage", "hubspot_owner_id"],
       "companies": ["name", "domain", "industry", "lifecyclestage", "hubspot_owner_id"],
       "deals":     ["dealname", "amount", "closedate", "dealstage", "hubspot_owner_id"],
       "tickets":   ["subject", "hs_pipeline_stage", "hs_ticket_category", "hubspot_owner_id"]
     }}'),
  ('staleness', 'Staleness',
   'Records not modified in the last N days.', true, '{"days": 365}'),
  ('consistency', 'Consistency',
   'Invalid email and phone formats.', true, '{"checks": ["email_format", "phone_format"]}'),
  ('adoption', 'Adoption',
   'Records with no owner, and open deals with no activity in N days.', true, '{"activity_days": 90}'),
  ('privacy_hygiene', 'Privacy hygiene',
   'Contacts missing a legal basis, or past the retention period. Configured per client.', false,
   '{"hubspot": {"legal_basis_property": null}, "retention_months": null}');

insert into public.weight_profile (id, name) values
  ('overall', 'Overall'),
  ('customer_agent', 'Customer agent'),
  ('prospecting_agent', 'Prospecting agent'),
  ('data_agent', 'Data agent');

insert into public.check_weight (profile_id, check_id, weight)
select p.profile_id, p.check_id, p.weight
from (values
  ('overall', 'duplicates', 1), ('overall', 'completeness', 1), ('overall', 'staleness', 1),
  ('overall', 'consistency', 1), ('overall', 'adoption', 1), ('overall', 'privacy_hygiene', 1),
  ('customer_agent', 'duplicates', 1), ('customer_agent', 'completeness', 3), ('customer_agent', 'staleness', 1),
  ('customer_agent', 'consistency', 2), ('customer_agent', 'adoption', 1), ('customer_agent', 'privacy_hygiene', 2),
  ('prospecting_agent', 'duplicates', 3), ('prospecting_agent', 'completeness', 2), ('prospecting_agent', 'staleness', 2),
  ('prospecting_agent', 'consistency', 1), ('prospecting_agent', 'adoption', 2), ('prospecting_agent', 'privacy_hygiene', 1),
  ('data_agent', 'duplicates', 3), ('data_agent', 'completeness', 2), ('data_agent', 'staleness', 1),
  ('data_agent', 'consistency', 3), ('data_agent', 'adoption', 1), ('data_agent', 'privacy_hygiene', 1)
) as p (profile_id, check_id, weight);
