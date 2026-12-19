BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TYPE "AssetType" AS ENUM ('LOGO','MARKETING_ASSET','CAMPAIGN_MATERIAL','LAUNCH_KIT','SALES_PRESENTATION');
CREATE TYPE "AssetRole" AS ENUM ('DEALER','DISTRIBUTOR','OEM_PARTNER','EMPLOYEE');

CREATE TABLE "marketing_assets" (
  "id" TEXT PRIMARY KEY,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "asset_type" "AssetType" NOT NULL,
  "is_public" BOOLEAN NOT NULL DEFAULT false,
  "allowed_roles" "AssetRole"[] NOT NULL DEFAULT ARRAY[]::"AssetRole"[],
  "is_published" BOOLEAN NOT NULL DEFAULT false,
  "media_asset_id" TEXT REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "deleted_at" TIMESTAMP(3),
  CONSTRAINT "public_logos_only" CHECK (NOT is_public OR (asset_type = 'LOGO' AND cardinality(allowed_roles) = 0)),
  CONSTRAINT "publishable_asset" CHECK (NOT is_published OR (deleted_at IS NULL AND media_asset_id IS NOT NULL AND (is_public OR cardinality(allowed_roles) > 0)))
);
CREATE UNIQUE INDEX "marketing_assets_media_asset_id_key" ON "marketing_assets"("media_asset_id");
CREATE INDEX "marketing_assets_is_published_asset_type_idx" ON "marketing_assets"("is_published","asset_type");
COMMIT;
