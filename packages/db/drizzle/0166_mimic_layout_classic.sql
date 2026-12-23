-- F4.427 / ADR 0145 (PROPOSED: a prototype for the owner's ruling, not to be merged
-- or deployed before it) — a mimic layout may carry a classic-SCADA drawing.
--
-- `bms.mimic_layouts.classic` is one JSON document, validated in full by
-- `mimicClassicDrawingSchema` (`packages/shared/src/contracts/mimic-classic.ts`) on
-- every write and re-parsed on every read. NULL is a layout that draws unit cards,
-- which is every existing row: no backfill, no default, no table rewrite.
--
-- The CHECK holds the outer shape only: an object. JSON `null` is refused, so "no
-- drawing" has one form, SQL NULL.
--
-- NO POLICY CHANGE. A column adds no row and no foreign key, so the policy and the
-- FORCE on `bms.mimic_layouts` (0088) cover it as they stand. No GRANT: 0041's
-- default privileges are on the table.
--
-- Forward-only and idempotent. No statement-breakpoint markers (the `0038` reason).

SET ROLE bms_owner;

ALTER TABLE bms.mimic_layouts ADD COLUMN IF NOT EXISTS classic jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'mimic_layouts_classic_check'
      AND conrelid = 'bms.mimic_layouts'::regclass
  ) THEN
    ALTER TABLE bms.mimic_layouts
      ADD CONSTRAINT mimic_layouts_classic_check CHECK (classic IS NULL OR jsonb_typeof(classic) = 'object');
  END IF;
END $$;

-- The migration asserts its own effect (the `0109` idiom): IF NOT EXISTS is silent
-- when a column of the same name and another type is already there.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'bms' AND table_name = 'mimic_layouts'
      AND column_name = 'classic' AND data_type = 'jsonb' AND is_nullable = 'YES'
  ) THEN
    RAISE EXCEPTION 'migration 0166: bms.mimic_layouts.classic is not a nullable jsonb column';
  END IF;
END $$;

RESET ROLE;
