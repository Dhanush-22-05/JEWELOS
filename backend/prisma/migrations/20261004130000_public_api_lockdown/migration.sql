-- JewelOS uses Express/Prisma for application data. Keep application
-- tables protected. PostgreSQL owners used by Prisma retain their normal owner access.
--
-- Explicit restrictive deny policies preserve fail-closed behavior.
DO $lockdown$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT c.oid, c.relname, c.relrowsecurity
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    IF NOT target.relrowsecurity THEN
      EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', 'public', target.relname);
    END IF;
  END LOOP;
END
$lockdown$;
