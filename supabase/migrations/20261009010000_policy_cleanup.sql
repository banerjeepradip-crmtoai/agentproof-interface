-- Advisor fixes after the initial schema.
--
-- 1. Split each "consultant writes" policy (FOR ALL) into INSERT / UPDATE / DELETE policies.
--    FOR ALL also covers SELECT, which overlapped with each table's read policy
--    (advisor: multiple_permissive_policies). Every read policy already lets consultants read.
-- 2. public.rls_auto_enable() is Supabase's event-trigger function that switches RLS on for new
--    tables. Event-trigger functions can't be called directly, but remove API execute anyway
--    (advisor: *_security_definer_function_executable).

do $$
declare
  t text;
begin
  foreach t in array array[
    'workspace', 'workspace_member',
    'check_config', 'weight_profile', 'check_weight',
    'scan', 'check_result', 'agent', 'agent_test', 'agent_test_run',
    'change_set', 'change', 'alert', 'compliance_item', 'report'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || ': consultant writes', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select private.is_consultant()))',
      t || ': consultant inserts', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select private.is_consultant())) with check ((select private.is_consultant()))',
      t || ': consultant updates', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select private.is_consultant()))',
      t || ': consultant deletes', t);
  end loop;
end;
$$;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
