-- Library organisation: who made each file (origin, prompt), the user's own
-- name, favourites, tags and flat folders, and a checksum to flag repeats.
-- Idempotent, like the workshop migrations.

ALTER TABLE "user_assets" ADD COLUMN IF NOT EXISTS "origin" TEXT NOT NULL DEFAULT 'upload';
ALTER TABLE "user_assets" ADD COLUMN IF NOT EXISTS "prompt" TEXT;
ALTER TABLE "user_assets" ADD COLUMN IF NOT EXISTS "title" TEXT;
ALTER TABLE "user_assets" ADD COLUMN IF NOT EXISTS "favorite" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user_assets" ADD COLUMN IF NOT EXISTS "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "user_assets" ADD COLUMN IF NOT EXISTS "folderId" TEXT;
ALTER TABLE "user_assets" ADD COLUMN IF NOT EXISTS "checksum" TEXT;

CREATE TABLE IF NOT EXISTS "asset_folders" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "asset_folders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "asset_folders_ownerId_name_key" ON "asset_folders"("ownerId", "name");
CREATE INDEX IF NOT EXISTS "user_assets_folderId_idx" ON "user_assets"("folderId");
CREATE INDEX IF NOT EXISTS "user_assets_userId_checksum_idx" ON "user_assets"("userId", "checksum");

DO $$ BEGIN
  ALTER TABLE "asset_folders" ADD CONSTRAINT "asset_folders_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "user_assets" ADD CONSTRAINT "user_assets_folderId_fkey"
    FOREIGN KEY ("folderId") REFERENCES "asset_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Files made before this migration: the generators named them by a fixed
-- pattern, so their origin can be read back from the name.
UPDATE "user_assets" SET "origin" = 'ai_clip'
  WHERE "origin" = 'upload' AND "kind" = 'VIDEO' AND "name" LIKE '% animada.mp4';
UPDATE "user_assets" SET "origin" = 'ai_image'
  WHERE "origin" = 'upload' AND "kind" = 'IMAGE' AND "name" ILIKE 'Background illustration%';
UPDATE "user_assets" SET "origin" = 'voice'
  WHERE "origin" = 'upload' AND "kind" = 'AUDIO'
    AND ("name" LIKE 'narracion-%' OR "name" LIKE 'toma-%' OR "name" LIKE 'voz-%');
UPDATE "user_assets" SET "origin" = 'music'
  WHERE "origin" = 'upload' AND "kind" = 'AUDIO' AND "name" LIKE 'musica-%';
UPDATE "user_assets" SET "origin" = 'sfx'
  WHERE "origin" = 'upload' AND "kind" = 'AUDIO' AND "name" LIKE 'efecto-%';
UPDATE "user_assets" SET "origin" = 'mix'
  WHERE "origin" = 'upload' AND "kind" = 'AUDIO' AND ("name" LIKE 'fondo-%' OR "name" LIKE 'mezcla-%');
