BEGIN;
SET LOCAL lock_timeout = '5s';
-- DropIndex
DROP INDEX "popular_searches_hit_count_idx";

-- AlterTable
ALTER TABLE "popular_searches" DROP CONSTRAINT "popular_searches_pkey",
ADD COLUMN     "country_code" VARCHAR(10) NOT NULL DEFAULT 'GLOBAL',
ADD CONSTRAINT "popular_searches_pkey" PRIMARY KEY ("query_text", "country_code");

-- AlterTable
ALTER TABLE "search_logs" ADD COLUMN     "business_user_id" TEXT,
ADD COLUMN     "country_code" VARCHAR(10) NOT NULL DEFAULT 'GLOBAL';


-- CreateIndex
CREATE INDEX "popular_searches_country_code_hit_count_idx" ON "popular_searches"("country_code", "hit_count" DESC);

-- CreateIndex
CREATE INDEX "search_logs_business_user_id_created_at_idx" ON "search_logs"("business_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "search_logs" ADD CONSTRAINT "search_logs_business_user_id_fkey" FOREIGN KEY ("business_user_id") REFERENCES "business_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


COMMIT;
