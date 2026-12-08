-- Voice and music workshop: audio tracks narrated block by block, their takes,
-- sound effects and versions, the project link and the render inputs a track
-- hands over. Idempotent, like the script workshop migration.

DO $$ BEGIN
  CREATE TYPE "AudioTrackStatus" AS ENUM ('DRAFT', 'GENERATING', 'READY', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "audio_tracks" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "scriptId" TEXT,
    "blocks" JSONB NOT NULL DEFAULT '[]',
    "engine" TEXT NOT NULL DEFAULT 'edge',
    "voiceId" TEXT,
    "voiceSettings" JSONB,
    "mix" JSONB,
    "musicPlan" JSONB,
    "musicAssetId" INTEGER,
    "status" "AudioTrackStatus" NOT NULL DEFAULT 'DRAFT',
    "progress" JSONB,
    "lastError" TEXT,
    "voiceAssetId" INTEGER,
    "bedAssetId" INTEGER,
    "previewAssetId" INTEGER,
    "captions" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "audio_tracks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "audio_takes" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "voiceId" TEXT NOT NULL,
    "settings" JSONB,
    "assetId" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "alignment" JSONB,
    "chosen" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audio_takes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "audio_cues" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'sfx',
    "blockId" TEXT,
    "offsetMs" INTEGER NOT NULL DEFAULT 0,
    "durationMs" INTEGER,
    "prompt" TEXT NOT NULL,
    "assetId" INTEGER,
    "gain" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audio_cues_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "audio_track_versions" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audio_track_versions_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "studio_projects" ADD COLUMN IF NOT EXISTS "audioTrackId" TEXT;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "audioTrackId" TEXT;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "musicVolume" DOUBLE PRECISION;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "ducking" BOOLEAN;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "captions" JSONB;

CREATE INDEX IF NOT EXISTS "audio_tracks_ownerId_updatedAt_idx" ON "audio_tracks"("ownerId", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "audio_tracks_scriptId_idx" ON "audio_tracks"("scriptId");
CREATE INDEX IF NOT EXISTS "audio_takes_trackId_blockId_createdAt_idx" ON "audio_takes"("trackId", "blockId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "audio_cues_trackId_createdAt_idx" ON "audio_cues"("trackId", "createdAt");
CREATE INDEX IF NOT EXISTS "audio_track_versions_trackId_createdAt_idx" ON "audio_track_versions"("trackId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "studio_projects_audioTrackId_idx" ON "studio_projects"("audioTrackId");

DO $$ BEGIN
  ALTER TABLE "audio_tracks" ADD CONSTRAINT "audio_tracks_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "audio_tracks" ADD CONSTRAINT "audio_tracks_scriptId_fkey"
    FOREIGN KEY ("scriptId") REFERENCES "scripts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "audio_takes" ADD CONSTRAINT "audio_takes_trackId_fkey"
    FOREIGN KEY ("trackId") REFERENCES "audio_tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "audio_cues" ADD CONSTRAINT "audio_cues_trackId_fkey"
    FOREIGN KEY ("trackId") REFERENCES "audio_tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "audio_track_versions" ADD CONSTRAINT "audio_track_versions_trackId_fkey"
    FOREIGN KEY ("trackId") REFERENCES "audio_tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "studio_projects" ADD CONSTRAINT "studio_projects_audioTrackId_fkey"
    FOREIGN KEY ("audioTrackId") REFERENCES "audio_tracks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
