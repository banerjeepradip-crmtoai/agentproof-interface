-- Fuzzy company-name matching: make the similarity threshold configurable and lower it to 0.75.
-- Measured on sample pairs (pg_trgm similarity): true duplicates 0.79-0.86
-- ("northwind logistics" / "northwind logistic" = 0.857), different companies sharing a word
-- 0.44-0.53. The old fixed 0.9 missed real duplicates. Accents are stripped by the scan engine
-- before keys are written ("Ekström" -> "ekstrom").

update public.check_config
   set params = params || '{"name_similarity": 0.75}'::jsonb
 where check_id = 'duplicates';

create or replace function public.finalize_scan(p_scan_id uuid) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_ws        uuid;
  v_overall   numeric;
  v_name_sim  numeric;
begin
  select s.workspace_id into v_ws from public.scan s where s.id = p_scan_id;
  if v_ws is null then
    raise exception 'scan % not found', p_scan_id;
  end if;

  select coalesce((c.params ->> 'name_similarity')::numeric, 0.75) into v_name_sim
    from public.check_config c where c.check_id = 'duplicates';
  v_name_sim := coalesce(v_name_sim, 0.75);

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
                and extensions.similarity(o.key_value, k.key_value) >= v_name_sim)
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
