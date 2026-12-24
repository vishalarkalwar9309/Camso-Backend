-- Additive SOW gap migration:
-- 1. Support TUTORIAL story type in testimonials (SOW Launch 1).
-- 2. Enforce uniqueness for non-product and business-user bookmarks.

ALTER TYPE "StoryType" ADD VALUE IF NOT EXISTS 'TUTORIAL';

CREATE UNIQUE INDEX IF NOT EXISTS "bookmarks_business_user_product_unique"
  ON "bookmarks" ("business_user_id", "product_id")
  WHERE "business_user_id" IS NOT NULL AND "product_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "bookmarks_user_document_unique"
  ON "bookmarks" ("user_id", "document_id")
  WHERE "user_id" IS NOT NULL AND "document_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "bookmarks_business_user_document_unique"
  ON "bookmarks" ("business_user_id", "document_id")
  WHERE "business_user_id" IS NOT NULL AND "document_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "bookmarks_user_testimonial_unique"
  ON "bookmarks" ("user_id", "testimonial_id")
  WHERE "user_id" IS NOT NULL AND "testimonial_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "bookmarks_business_user_testimonial_unique"
  ON "bookmarks" ("business_user_id", "testimonial_id")
  WHERE "business_user_id" IS NOT NULL AND "testimonial_id" IS NOT NULL;
