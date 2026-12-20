BEGIN;
SET LOCAL lock_timeout = '5s';

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ClaimAttachmentKind" AS ENUM ('PHOTO', 'INVOICE');

-- CreateEnum
CREATE TYPE "StockStatus" AS ENUM ('IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'MADE_TO_ORDER');

-- CreateEnum
CREATE TYPE "SelectorToolType" AS ENUM ('PRODUCT_SELECTOR', 'REVERSE_TRACK', 'RUBBER_PAD');

-- CreateEnum
CREATE TYPE "CalculatorToolType" AS ENUM ('PRESSURE_ADVISOR', 'TKPH_SELECTOR', 'LOCS_CALCULATOR', 'MHE_INTENSITY_CALCULATOR');

-- CreateTable
CREATE TABLE "claims" (
    "id" TEXT NOT NULL,
    "claim_number" VARCHAR(40) NOT NULL,
    "organization_id" TEXT NOT NULL,
    "submitted_by_id" TEXT NOT NULL,
    "product_id" TEXT,
    "product_name" VARCHAR(255) NOT NULL,
    "product_code" VARCHAR(100),
    "serial_number" VARCHAR(120),
    "invoice_number" VARCHAR(120),
    "description" TEXT NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'SUBMITTED',
    "status_explanation" TEXT,
    "resolution_notes" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_attachments" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "media_asset_id" TEXT NOT NULL,
    "kind" "ClaimAttachmentKind" NOT NULL,
    "uploaded_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_status_history" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "status" "ClaimStatus" NOT NULL,
    "note" TEXT,
    "updated_by" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_messages" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "sender_type" VARCHAR(30) NOT NULL,
    "sender_id" TEXT NOT NULL,
    "sender_name" VARCHAR(255),
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_availabilities" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "region" VARCHAR(100) NOT NULL DEFAULT 'GLOBAL',
    "stock_status" "StockStatus" NOT NULL DEFAULT 'IN_STOCK',
    "available_qty" INTEGER NOT NULL DEFAULT 0,
    "lead_time_days" INTEGER NOT NULL DEFAULT 0,
    "lead_time_label" VARCHAR(100),
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_availabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability_reports" (
    "id" TEXT NOT NULL,
    "reference" VARCHAR(40) NOT NULL,
    "organization_id" TEXT NOT NULL,
    "submitted_by_id" TEXT NOT NULL,
    "product_id" TEXT,
    "product_name" VARCHAR(255) NOT NULL,
    "product_code" VARCHAR(100),
    "stock_status" "StockStatus" NOT NULL,
    "stock_quantity" INTEGER NOT NULL DEFAULT 0,
    "lead_time" VARCHAR(100),
    "location" VARCHAR(200),
    "notes" TEXT,
    "review_status" VARCHAR(40) NOT NULL DEFAULT 'RECEIVED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "availability_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_updates" (
    "id" TEXT NOT NULL,
    "product_id" TEXT,
    "product_name" VARCHAR(255) NOT NULL,
    "product_code" VARCHAR(100),
    "title" VARCHAR(255) NOT NULL,
    "region" VARCHAR(100) NOT NULL DEFAULT 'GLOBAL',
    "country_code" VARCHAR(10),
    "currency" VARCHAR(10) NOT NULL DEFAULT 'EUR',
    "unit_price" DECIMAL(12,2),
    "previous_price" DECIMAL(12,2),
    "formatted_price" VARCHAR(100),
    "effective_date" TIMESTAMP(3) NOT NULL,
    "expiry_date" TIMESTAMP(3),
    "change_summary" TEXT,
    "notes" TEXT,
    "items" JSONB,
    "is_confirmed" BOOLEAN NOT NULL DEFAULT true,
    "status" VARCHAR(40) NOT NULL DEFAULT 'ACTIVE',
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricing_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_sheets" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "region" VARCHAR(100) NOT NULL DEFAULT 'GLOBAL',
    "currency" VARCHAR(10) NOT NULL DEFAULT 'EUR',
    "effective_date" TIMESTAMP(3) NOT NULL,
    "format" VARCHAR(20) NOT NULL DEFAULT 'PDF',
    "media_asset_id" TEXT,
    "allowed_roles" "BusinessType"[] DEFAULT ARRAY['DISTRIBUTOR']::"BusinessType"[],
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "price_sheets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "selector_fitment_rules" (
    "id" TEXT NOT NULL,
    "tool_type" "SelectorToolType" NOT NULL,
    "equipment_make" VARCHAR(120),
    "equipment_model" VARCHAR(120),
    "product_type" VARCHAR(50),
    "application" VARCHAR(120),
    "surface" VARCHAR(120),
    "dimensions" JSONB,
    "recommended_product_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "selector_fitment_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calculator_configs" (
    "id" TEXT NOT NULL,
    "tool_type" "CalculatorToolType" NOT NULL,
    "formula_configured" BOOLEAN NOT NULL DEFAULT true,
    "dropdown_options" JSONB,
    "bounds" JSONB,
    "coefficients" JSONB NOT NULL,
    "safety_information" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "specification_notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calculator_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "claims_claim_number_key" ON "claims"("claim_number");
CREATE INDEX "claims_organization_id_status_idx" ON "claims"("organization_id", "status");
CREATE INDEX "claims_submitted_by_id_created_at_idx" ON "claims"("submitted_by_id", "created_at");
CREATE INDEX "claims_status_updated_at_idx" ON "claims"("status", "updated_at");

CREATE INDEX "claim_attachments_claim_id_kind_idx" ON "claim_attachments"("claim_id", "kind");
CREATE INDEX "claim_attachments_media_asset_id_idx" ON "claim_attachments"("media_asset_id");

CREATE INDEX "claim_status_history_claim_id_created_at_idx" ON "claim_status_history"("claim_id", "created_at");

CREATE INDEX "claim_messages_claim_id_created_at_idx" ON "claim_messages"("claim_id", "created_at");

CREATE INDEX "product_availabilities_product_id_is_active_idx" ON "product_availabilities"("product_id", "is_active");
CREATE INDEX "product_availabilities_organization_id_is_active_idx" ON "product_availabilities"("organization_id", "is_active");
CREATE INDEX "product_availabilities_region_stock_status_idx" ON "product_availabilities"("region", "stock_status");

CREATE UNIQUE INDEX "availability_reports_reference_key" ON "availability_reports"("reference");
CREATE INDEX "availability_reports_organization_id_created_at_idx" ON "availability_reports"("organization_id", "created_at");
CREATE INDEX "availability_reports_review_status_created_at_idx" ON "availability_reports"("review_status", "created_at");

CREATE INDEX "pricing_updates_is_published_region_effective_date_idx" ON "pricing_updates"("is_published", "region", "effective_date");
CREATE INDEX "pricing_updates_product_id_idx" ON "pricing_updates"("product_id");

CREATE INDEX "price_sheets_is_published_region_idx" ON "price_sheets"("is_published", "region");

CREATE INDEX "selector_fitment_rules_tool_type_is_active_priority_idx" ON "selector_fitment_rules"("tool_type", "is_active", "priority");

CREATE UNIQUE INDEX "calculator_configs_tool_type_key" ON "calculator_configs"("tool_type");

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "business_organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "business_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "claim_attachments" ADD CONSTRAINT "claim_attachments_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "claim_attachments" ADD CONSTRAINT "claim_attachments_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "claim_status_history" ADD CONSTRAINT "claim_status_history_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "claim_messages" ADD CONSTRAINT "claim_messages_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "product_availabilities" ADD CONSTRAINT "product_availabilities_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_availabilities" ADD CONSTRAINT "product_availabilities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "business_organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "availability_reports" ADD CONSTRAINT "availability_reports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "business_organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "availability_reports" ADD CONSTRAINT "availability_reports_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "business_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "availability_reports" ADD CONSTRAINT "availability_reports_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pricing_updates" ADD CONSTRAINT "pricing_updates_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "price_sheets" ADD CONSTRAINT "price_sheets_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Align legacy user_calculations.updated_at default with Prisma @updatedAt
ALTER TABLE "user_calculations" ALTER COLUMN "updated_at" DROP DEFAULT;

COMMIT;
