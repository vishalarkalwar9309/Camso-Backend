BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "documents" ALTER COLUMN "access_level" SET DEFAULT 'ADMIN';

-- Before migration 8 no access decision was recorded. Its default made
-- pre-existing files public. Quarantine only that ambiguous PUBLIC cohort.
-- A shadow schema has no migration ledger and no historical documents.
DO $$
DECLARE
  cutoff timestamptz;
BEGIN
  IF EXISTS (SELECT 1 FROM "documents" WHERE "access_level" = 'PUBLIC') THEN
    SELECT min(finished_at) INTO cutoff FROM "_prisma_migrations"
    WHERE migration_name = '20261017210000_round1_tester_fixes_and_features'
      AND rolled_back_at IS NULL;
    IF cutoff IS NULL THEN
      RAISE EXCEPTION 'Missing document classification migration history. Review before upgrading.';
    END IF;
    UPDATE "documents" SET "access_level" = 'ADMIN'
    WHERE "access_level" = 'PUBLIC' AND "created_at" <= (cutoff AT TIME ZONE 'UTC');
  END IF;
END $$;

COMMIT;
