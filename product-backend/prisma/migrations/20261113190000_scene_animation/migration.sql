-- Scene animation: how a video animates its scene stills (local FFmpeg or
-- image-to-video AI), the setting each render used, and the cache of AI clips
-- so a still is not paid for twice. Idempotent, like the workshop migrations.

ALTER TABLE "videos" ADD COLUMN IF NOT EXISTS "animation" JSONB;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "animation" JSONB;

CREATE TABLE IF NOT EXISTS "scene_clips" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "sourceAssetId" INTEGER NOT NULL,
    "providerId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptHash" TEXT NOT NULL,
    "aspect" TEXT NOT NULL,
    "seconds" DOUBLE PRECISION,
    "clipAssetId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "externalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "scene_clips_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "scene_clips_sourceAssetId_providerId_promptHash_aspect_key"
  ON "scene_clips"("sourceAssetId", "providerId", "promptHash", "aspect");
CREATE INDEX IF NOT EXISTS "scene_clips_ownerId_updatedAt_idx" ON "scene_clips"("ownerId", "updatedAt" DESC);

DO $$ BEGIN
  ALTER TABLE "scene_clips" ADD CONSTRAINT "scene_clips_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
