-- Run after 20261004130000_public_api_lockdown on an isolated Supabase clone.
-- The query is read-only and raises an exception if any client role can access
-- public application tables or execute the SECURITY DEFINER helper.
DO $verification$
DECLARE
  target record;
  client_role text;
  privilege_name text;
  api_policy_count integer;
BEGIN
  FOR target IN
    SELECT c.oid, c.relname
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
      FOREACH privilege_name IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']
      LOOP
        IF has_table_privilege(client_role, target.oid, privilege_name) THEN
          RAISE EXCEPTION 'Unexpected % privilege for % on public.%', privilege_name, client_role, target.relname;
        END IF;
      END LOOP;
    END LOOP;

    SELECT count(*) INTO api_policy_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = target.relname
      AND policyname = 'deny_direct_api_clients'
      AND permissive = 'RESTRICTIVE'
      AND qual = 'false'
      AND with_check = 'false';
    IF api_policy_count <> 1 THEN
      RAISE EXCEPTION 'Missing fail-closed API policy on public.%', target.relname;
    END IF;
  END LOOP;

  IF has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE')
     OR has_function_privilege('service_role', 'public.rls_auto_enable()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Client or service role can execute public.rls_auto_enable()';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_event_trigger AS e
    WHERE e.evtname = 'ensure_rls'
      AND e.evtevent = 'ddl_command_end'
      AND e.evtenabled = 'O'
      AND e.evtfoid = 'public.rls_auto_enable()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'The ensure_rls event trigger is missing or disabled';
  END IF;
END
$verification$;
