-- F1.3 / ADR 0143 decision 12 - bms.device_profiles accepts BACnet profiles
-- (plan docs/plans/f1.3-bacnet-ip-read-adapter.md section 5, PR 4).
--
-- device_profiles_protocol_check was CHECK (protocol = 'modbus_tcp') (0164).
-- It becomes CHECK (protocol IN ('modbus_tcp', 'bacnet')), the list
-- DEVICE_PROFILE_PROTOCOLS (packages/shared/src/ingest-device-profile.ts),
-- pinned equal by tests/f1.3-device-profiles-protocol.test.ts. Any other
-- protocol is still refused (23514).
--
-- Nothing else changes. The column name registers stays (plan Q5): for a BACnet
-- profile it holds the point list, and the existing check of 1 to 256 entries
-- now also bounds that list. The API validates each entry per protocol before a
-- write. The ingest host never reads this table: binding copies a profile into
-- rtu_connection_configs.config.device (ADR 0141 decision 15). Tenancy, policy
-- and grants are unchanged (ADR 0043, ADR 0045): the table stays ENABLE and
-- FORCE row level security with the strict tenant_isolation policy, bms_tenant
-- keeps SELECT and INSERT, bms_fleet keeps SELECT, so this migration writes no
-- GRANT, no REVOKE, no table, no column and no policy.
--
-- THE ONE DROP AND ADD. Both run in the migration's one transaction, so no
-- moment exists without a check. The ADD validates every existing row under an
-- ACCESS EXCLUSIVE lock; every row passes, because the old check allowed only
-- modbus_tcp, and the table is small (an organization's hand-saved profiles).
--
-- pnpm db:migrate connects as DATABASE_URL_SUPERUSER (bms_app), hence the one
-- SET ROLE bms_owner / RESET ROLE bracket: bms_owner owns the table. Forward-only
-- and idempotent: the constraint is dropped IF EXISTS before it is added (the
-- 0153 idiom, as 0164 does for the organizations check), so a re-run lands on the
-- same definition. No statement-breakpoint markers (the 0038 reason).

SET LOCAL lock_timeout = '5s';

SET ROLE bms_owner;

ALTER TABLE bms.device_profiles DROP CONSTRAINT IF EXISTS device_profiles_protocol_check;

ALTER TABLE bms.device_profiles
  ADD CONSTRAINT device_profiles_protocol_check
  CHECK (protocol IN ('modbus_tcp', 'bacnet'));

RESET ROLE;

RESET lock_timeout;

-- The proof, as the migrator's own superuser role, in the 0164 shape. It fails
-- the migration here rather than in the API if the definition is not exactly
-- the two protocols, or if row security or a grant drifted.
DO $$
DECLARE
  verb text;
  def text;
  policies integer;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO def
    FROM pg_constraint
   WHERE conname = 'device_profiles_protocol_check' AND conrelid = 'bms.device_profiles'::regclass;
  IF def IS NULL THEN
    RAISE EXCEPTION 'migration 0165: constraint device_profiles_protocol_check is missing on bms.device_profiles';
  END IF;
  IF def NOT LIKE '%''modbus_tcp''%' OR def NOT LIKE '%''bacnet''%' THEN
    RAISE EXCEPTION 'migration 0165: device_profiles_protocol_check does not name both modbus_tcp and bacnet: %', def;
  END IF;
  IF (SELECT count(*) FROM regexp_matches(def, '''[^'']+''', 'g')) <> 2 THEN
    RAISE EXCEPTION 'migration 0165: device_profiles_protocol_check names a protocol other than modbus_tcp and bacnet: %', def;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
      JOIN pg_namespace ns ON ns.oid = c.relnamespace
     WHERE ns.nspname = 'bms' AND c.relname = 'device_profiles'
       AND c.relrowsecurity AND c.relforcerowsecurity
  ) THEN
    RAISE EXCEPTION 'migration 0165: bms.device_profiles row level security is not enabled and forced';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'bms' AND tablename = 'device_profiles' AND policyname = 'tenant_isolation'
       AND qual LIKE '%app.current_organization%' AND with_check LIKE '%app.current_organization%'
       AND qual NOT LIKE '%IS NULL%' AND with_check NOT LIKE '%IS NULL%'
       AND qual !~* '\mor\M' AND with_check !~* '\mor\M'
  ) THEN
    RAISE EXCEPTION 'migration 0165: policy tenant_isolation on bms.device_profiles does not scope USING and WITH CHECK to app.current_organization alone';
  END IF;
  SELECT count(*) INTO policies FROM pg_policies WHERE schemaname = 'bms' AND tablename = 'device_profiles';
  IF policies <> 1 THEN
    RAISE EXCEPTION 'migration 0165: bms.device_profiles carries % policies; tenant_isolation must be the only one', policies;
  END IF;

  FOREACH verb IN ARRAY ARRAY['SELECT', 'INSERT'] LOOP
    IF NOT has_table_privilege('bms_tenant', 'bms.device_profiles', verb) THEN
      RAISE EXCEPTION 'migration 0165: bms_tenant holds no % on bms.device_profiles', verb;
    END IF;
  END LOOP;
  FOREACH verb IN ARRAY ARRAY['UPDATE', 'DELETE'] LOOP
    IF has_table_privilege('bms_tenant', 'bms.device_profiles', verb) THEN
      RAISE EXCEPTION 'migration 0165: bms_tenant holds % on bms.device_profiles', verb;
    END IF;
  END LOOP;

  IF NOT has_table_privilege('bms_fleet', 'bms.device_profiles', 'SELECT') THEN
    RAISE EXCEPTION 'migration 0165: bms_fleet holds no SELECT on bms.device_profiles';
  END IF;
  FOREACH verb IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE'] LOOP
    IF has_table_privilege('bms_fleet', 'bms.device_profiles', verb) THEN
      RAISE EXCEPTION 'migration 0165: bms_fleet holds % on bms.device_profiles', verb;
    END IF;
  END LOOP;
END $$;
