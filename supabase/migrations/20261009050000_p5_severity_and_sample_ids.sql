-- AgentProof P5: stricter severities for checks where small error rates already hurt AI agents,
-- and client control over example record IDs (on/off per workspace + automatic expiry).

-- 1. Severity thresholds (score = share of clean records; below "high" => high, below "medium" => medium).
update public.check_config set severity_thresholds = '{"high": 0.95, "medium": 0.98}'::jsonb
 where check_id = 'duplicates';
update public.check_config set severity_thresholds = '{"high": 0.90, "medium": 0.97}'::jsonb
 where check_id = 'consistency';

-- 2. Per-workspace settings for example record IDs.
alter table public.workspace
  add column store_sample_ids     boolean not null default true,
  add column sample_id_retention_days integer not null default 180
    check (sample_id_retention_days between 1 and 3650);

-- Never store IDs for a workspace that switched them off (covers every write path).
create function private.strip_sample_ids() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.workspace w where w.id = new.workspace_id and not w.store_sample_ids) then
    new.sample_record_ids := '{}';
  end if;
  return new;
end;
$$;
create trigger check_result_strip_sample_ids
  before insert or update of sample_record_ids on public.check_result
  for each row execute function private.strip_sample_ids();

-- Switching IDs off also clears the ones already stored.
create function private.clear_sample_ids_on_optout() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.store_sample_ids and not new.store_sample_ids then
    update public.check_result set sample_record_ids = '{}'
     where workspace_id = new.id and sample_record_ids <> '{}';
    insert into public.audit_log (workspace_id, actor, actor_user, action, details)
    values (new.id, 'consultant', (select auth.uid()), 'sample_ids.disabled', '{}'::jsonb);
  end if;
  return new;
end;
$$;
create trigger workspace_clear_sample_ids
  after update of store_sample_ids on public.workspace
  for each row execute function private.clear_sample_ids_on_optout();

-- 3. Daily expiry of example IDs, added to the existing retention sweep.
create or replace function private.retention_sweep() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_snapshots  integer;
  v_id_expired integer;
begin
  -- Step 0: snapshot results deleted after 14 days
  delete from public.scan where type = 'snapshot' and created_at < now() - interval '14 days';
  get diagnostics v_snapshots = row_count;

  -- Leftover match keys from scans that never finished
  delete from public.scan_dup_key k using public.scan s
   where s.id = k.scan_id and s.created_at < now() - interval '1 day';

  -- Stale OAuth state
  delete from public.oauth_state where created_at < now() - interval '1 hour';

  -- Example record IDs expire per workspace (counts and scores stay)
  update public.check_result r
     set sample_record_ids = '{}'
    from public.scan s, public.workspace w
   where s.id = r.scan_id and w.id = r.workspace_id
     and r.sample_record_ids <> '{}'
     and coalesce(s.finished_at, s.created_at) < now() - make_interval(days => w.sample_id_retention_days);
  get diagnostics v_id_expired = row_count;

  -- Step 2: clear before/after values after the change set's deletion date (the log entry stays)
  update public.change c
     set before_value = null, after_value = null
    from public.change_set cs
   where cs.id = c.change_set_id
     and cs.delete_snapshot_at < now()
     and (c.before_value is not null or c.after_value is not null);

  insert into public.audit_log (actor, action, details)
  values ('system', 'retention.sweep',
          jsonb_build_object('snapshot_scans_deleted', v_snapshots, 'sample_id_rows_expired', v_id_expired));
end;
$$;
revoke execute on function private.retention_sweep() from public, anon, authenticated;
