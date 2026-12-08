-- Video workshop: videos that assemble a project's scenes, a script and an
-- audio track; their cuts (shorts), reusable brand kits and the finishing
-- inputs a render now carries. Idempotent, like the audio workshop migration.

CREATE TABLE IF NOT EXISTS "brand_kits" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "logoAssetId" INTEGER,
    "logoPosition" TEXT NOT NULL DEFAULT 'top-right',
    "logoOpacity" DOUBLE PRECISION NOT NULL DEFAULT 0.85,
    "logoScale" DOUBLE PRECISION NOT NULL DEFAULT 0.14,
    "introAssetId" INTEGER,
    "outroAssetId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "brand_kits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "videos" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "projectId" TEXT,
    "scriptId" TEXT,
    "audioTrackId" TEXT,
    "brandKitId" TEXT,
    "formats" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lookId" TEXT,
    "visualStyleId" TEXT,
    "voiceId" TEXT,
    "quality" JSONB,
    "captionStyle" JSONB,
    "cover" JSONB,
    "publish" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "videos_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "video_cuts" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER NOT NULL,
    "formatId" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "video_cuts_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "videoId" TEXT;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "cutId" TEXT;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "quality" JSONB;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "captionStyle" JSONB;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "brand" JSONB;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "cover" JSONB;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "clipRange" JSONB;

CREATE INDEX IF NOT EXISTS "brand_kits_ownerId_updatedAt_idx" ON "brand_kits"("ownerId", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "videos_ownerId_updatedAt_idx" ON "videos"("ownerId", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "videos_projectId_idx" ON "videos"("projectId");
CREATE INDEX IF NOT EXISTS "videos_scriptId_idx" ON "videos"("scriptId");
CREATE INDEX IF NOT EXISTS "videos_audioTrackId_idx" ON "videos"("audioTrackId");
CREATE INDEX IF NOT EXISTS "video_cuts_videoId_startMs_idx" ON "video_cuts"("videoId", "startMs");
CREATE INDEX IF NOT EXISTS "render_jobs_videoId_createdAt_idx" ON "render_jobs"("videoId", "createdAt" DESC);

DO $$ BEGIN
  ALTER TABLE "brand_kits" ADD CONSTRAINT "brand_kits_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "videos" ADD CONSTRAINT "videos_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "videos" ADD CONSTRAINT "videos_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "studio_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "videos" ADD CONSTRAINT "videos_scriptId_fkey"
    FOREIGN KEY ("scriptId") REFERENCES "scripts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "videos" ADD CONSTRAINT "videos_audioTrackId_fkey"
    FOREIGN KEY ("audioTrackId") REFERENCES "audio_tracks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "videos" ADD CONSTRAINT "videos_brandKitId_fkey"
    FOREIGN KEY ("brandKitId") REFERENCES "brand_kits"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "video_cuts" ADD CONSTRAINT "video_cuts_videoId_fkey"
    FOREIGN KEY ("videoId") REFERENCES "videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "render_jobs" ADD CONSTRAINT "render_jobs_videoId_fkey"
    FOREIGN KEY ("videoId") REFERENCES "videos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
