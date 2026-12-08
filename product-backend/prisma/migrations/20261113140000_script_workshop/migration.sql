-- Script workshop: scripts made of blocks, their versions and chat, and the
-- project link. Idempotent, like the research workshop migration.

DO $$ BEGIN
  CREATE TYPE "ScriptStatus" AS ENUM ('DRAFT', 'WRITING', 'READY', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "scripts" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "researchId" TEXT,
    "angleId" TEXT,
    "factIds" JSONB NOT NULL DEFAULT '[]',
    "tone" TEXT NOT NULL DEFAULT 'didactico',
    "durationSeconds" INTEGER NOT NULL DEFAULT 45,
    "styleId" TEXT,
    "status" "ScriptStatus" NOT NULL DEFAULT 'DRAFT',
    "blocks" JSONB NOT NULL DEFAULT '[]',
    "publish" JSONB,
    "review" JSONB,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "scripts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "script_versions" (
    "id" TEXT NOT NULL,
    "scriptId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "blocks" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "script_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "script_messages" (
    "id" TEXT NOT NULL,
    "scriptId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "proposal" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "script_messages_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "studio_projects" ADD COLUMN IF NOT EXISTS "scriptId" TEXT;

CREATE INDEX IF NOT EXISTS "scripts_ownerId_updatedAt_idx" ON "scripts"("ownerId", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "scripts_researchId_idx" ON "scripts"("researchId");
CREATE INDEX IF NOT EXISTS "script_versions_scriptId_createdAt_idx" ON "script_versions"("scriptId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "script_messages_scriptId_createdAt_idx" ON "script_messages"("scriptId", "createdAt");
CREATE INDEX IF NOT EXISTS "studio_projects_scriptId_idx" ON "studio_projects"("scriptId");

DO $$ BEGIN
  ALTER TABLE "scripts" ADD CONSTRAINT "scripts_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "scripts" ADD CONSTRAINT "scripts_researchId_fkey"
    FOREIGN KEY ("researchId") REFERENCES "research"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "script_versions" ADD CONSTRAINT "script_versions_scriptId_fkey"
    FOREIGN KEY ("scriptId") REFERENCES "scripts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "script_messages" ADD CONSTRAINT "script_messages_scriptId_fkey"
    FOREIGN KEY ("scriptId") REFERENCES "scripts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "studio_projects" ADD CONSTRAINT "studio_projects_scriptId_fkey"
    FOREIGN KEY ("scriptId") REFERENCES "scripts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
