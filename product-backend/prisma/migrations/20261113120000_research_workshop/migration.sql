-- Research workshop: research entity, its sources and Q&A messages, and the
-- project link. Idempotent, like the studio tables migration.

DO $$ BEGIN
  CREATE TYPE "ResearchStatus" AS ENUM ('DRAFT', 'RUNNING', 'READY', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ResearchSourceKind" AS ENUM ('URL', 'YOUTUBE', 'FILE', 'NOTE', 'SEARCH');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ResearchSourceStatus" AS ENUM ('PENDING', 'READY', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "research" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "status" "ResearchStatus" NOT NULL DEFAULT 'DRAFT',
    "brief" JSONB,
    "chosenAngleId" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "research_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "research_sources" (
    "id" TEXT NOT NULL,
    "researchId" TEXT NOT NULL,
    "kind" "ResearchSourceKind" NOT NULL,
    "url" TEXT,
    "title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" "ResearchSourceStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "included" BOOLEAN NOT NULL DEFAULT true,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "research_sources_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "research_messages" (
    "id" TEXT NOT NULL,
    "researchId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "citations" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "research_messages_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "studio_projects" ADD COLUMN IF NOT EXISTS "researchId" TEXT;

CREATE INDEX IF NOT EXISTS "research_ownerId_updatedAt_idx" ON "research"("ownerId", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "research_sources_researchId_createdAt_idx" ON "research_sources"("researchId", "createdAt");
CREATE INDEX IF NOT EXISTS "research_messages_researchId_createdAt_idx" ON "research_messages"("researchId", "createdAt");
CREATE INDEX IF NOT EXISTS "studio_projects_researchId_idx" ON "studio_projects"("researchId");

DO $$ BEGIN
  ALTER TABLE "research" ADD CONSTRAINT "research_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "research_sources" ADD CONSTRAINT "research_sources_researchId_fkey"
    FOREIGN KEY ("researchId") REFERENCES "research"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "research_messages" ADD CONSTRAINT "research_messages_researchId_fkey"
    FOREIGN KEY ("researchId") REFERENCES "research"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "studio_projects" ADD CONSTRAINT "studio_projects_researchId_fkey"
    FOREIGN KEY ("researchId") REFERENCES "research"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
