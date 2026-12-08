-- Scenes workshop: storyboards built from a script, their versions and the
-- project link. Idempotent, like the other workshop migrations.

CREATE TABLE IF NOT EXISTS "storyboards" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "scriptId" TEXT,
    "audioTrackId" TEXT,
    "formatId" TEXT NOT NULL DEFAULT 'youtube',
    "visualStyleId" TEXT,
    "lookId" TEXT,
    "scenes" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "storyboards_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "storyboard_versions" (
    "id" TEXT NOT NULL,
    "storyboardId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "scenes" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "storyboard_versions_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "studio_projects" ADD COLUMN IF NOT EXISTS "storyboardId" TEXT;

CREATE INDEX IF NOT EXISTS "storyboards_ownerId_updatedAt_idx" ON "storyboards"("ownerId", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "storyboards_scriptId_idx" ON "storyboards"("scriptId");
CREATE INDEX IF NOT EXISTS "storyboard_versions_storyboardId_createdAt_idx" ON "storyboard_versions"("storyboardId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "studio_projects_storyboardId_idx" ON "studio_projects"("storyboardId");

DO $$ BEGIN
  ALTER TABLE "storyboards" ADD CONSTRAINT "storyboards_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "storyboards" ADD CONSTRAINT "storyboards_scriptId_fkey"
    FOREIGN KEY ("scriptId") REFERENCES "scripts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "storyboards" ADD CONSTRAINT "storyboards_audioTrackId_fkey"
    FOREIGN KEY ("audioTrackId") REFERENCES "audio_tracks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "storyboard_versions" ADD CONSTRAINT "storyboard_versions_storyboardId_fkey"
    FOREIGN KEY ("storyboardId") REFERENCES "storyboards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "studio_projects" ADD CONSTRAINT "studio_projects_storyboardId_fkey"
    FOREIGN KEY ("storyboardId") REFERENCES "storyboards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
