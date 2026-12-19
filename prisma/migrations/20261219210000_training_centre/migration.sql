BEGIN;
SET LOCAL lock_timeout = '5s';
-- CreateTable
CREATE TABLE "training_modules" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "allowed_roles" "AssetRole"[] DEFAULT ARRAY[]::"AssetRole"[],
    "passing_percent" INTEGER,
    "allow_retry" BOOLEAN,
    "certification_enabled" BOOLEAN NOT NULL DEFAULT false,
    "certificate_title" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "training_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_lessons" (
    "id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "content" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_required" BOOLEAN NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "video_media_asset_id" TEXT,
    "document_id" TEXT,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "training_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_progress" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "learner_key" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "position_seconds" INTEGER NOT NULL DEFAULT 0,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "training_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_quiz_questions" (
    "id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" TEXT[],
    "correct_indices" INTEGER[],
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "training_quiz_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_submissions" (
    "id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "learner_key" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "request_key" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "max_score" INTEGER NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_certifications" (
    "id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "learner_key" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_certifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "training_modules_is_published_sort_order_idx" ON "training_modules"("is_published", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "training_lessons_video_media_asset_id_key" ON "training_lessons"("video_media_asset_id");

-- CreateIndex
CREATE INDEX "training_lessons_module_id_sort_order_idx" ON "training_lessons"("module_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "training_progress_lesson_id_learner_key_revision_key" ON "training_progress"("lesson_id", "learner_key", "revision");

-- CreateIndex
CREATE INDEX "training_quiz_questions_module_id_sort_order_idx" ON "training_quiz_questions"("module_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "training_submissions_module_id_learner_key_revision_request_key" ON "training_submissions"("module_id", "learner_key", "revision", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "training_certifications_submission_id_key" ON "training_certifications"("submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "training_certifications_module_id_learner_key_key" ON "training_certifications"("module_id", "learner_key");

-- AddForeignKey
ALTER TABLE "training_lessons" ADD CONSTRAINT "training_lessons_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "training_modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_lessons" ADD CONSTRAINT "training_lessons_video_media_asset_id_fkey" FOREIGN KEY ("video_media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_lessons" ADD CONSTRAINT "training_lessons_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_progress" ADD CONSTRAINT "training_progress_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "training_lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_quiz_questions" ADD CONSTRAINT "training_quiz_questions_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "training_modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_submissions" ADD CONSTRAINT "training_submissions_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "training_modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_certifications" ADD CONSTRAINT "training_certifications_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "training_modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_certifications" ADD CONSTRAINT "training_certifications_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "training_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE training_modules ADD CONSTRAINT training_pass_range CHECK (passing_percent BETWEEN 0 AND 100);
ALTER TABLE training_submissions ADD CONSTRAINT valid_score CHECK (max_score > 0 AND score BETWEEN 0 AND max_score);
COMMIT;
