BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TYPE "DocumentAccessLevel" ADD VALUE 'EMPLOYEE' BEFORE 'PUBLIC';
CREATE TABLE "employee_entitlements" (
  "user_id" TEXT PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL
);
COMMIT;
