-- Studio + user styles. Idempotent: recovers DBs that were pushed ahead of migrate
-- and renames legacy Spanish column listoKey -> readyKey (R-22).

DO $$ BEGIN
  CREATE TYPE "StudioProjectStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "StudioSessionStatus" AS ENUM ('IDLE', 'RUNNING', 'WAITING', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "user_styles" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "styleId" TEXT NOT NULL,
    "cardJson" JSONB NOT NULL,
    "skillMarkdown" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "user_styles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "studio_projects" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "styleId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "formatId" TEXT NOT NULL,
    "status" "StudioProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "workspacePath" TEXT NOT NULL,
    "brief" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "studio_projects_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "project_artifacts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "readyKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "textContent" TEXT,
    "storedPath" TEXT,
    "assetId" INTEGER,
    "renderJobId" TEXT,
    "byteSize" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "project_artifacts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "studio_sessions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "status" "StudioSessionStatus" NOT NULL DEFAULT 'IDLE',
    "running" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "studio_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "studio_messages" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "toolCalls" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "studio_messages_pkey" PRIMARY KEY ("id")
);

-- Legacy push used Spanish listoKey; Prisma schema expects readyKey.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'project_artifacts' AND column_name = 'listoKey'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'project_artifacts' AND column_name = 'readyKey'
  ) THEN
    ALTER INDEX IF EXISTS "project_artifacts_projectId_listoKey_key" RENAME TO "project_artifacts_projectId_readyKey_key";
    ALTER TABLE "project_artifacts" RENAME COLUMN "listoKey" TO "readyKey";
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "user_styles_ownerId_styleId_key" ON "user_styles"("ownerId", "styleId");
CREATE INDEX IF NOT EXISTS "user_styles_ownerId_createdAt_idx" ON "user_styles"("ownerId", "createdAt" DESC);

CREATE UNIQUE INDEX IF NOT EXISTS "studio_projects_ownerId_slug_key" ON "studio_projects"("ownerId", "slug");
CREATE INDEX IF NOT EXISTS "studio_projects_ownerId_createdAt_idx" ON "studio_projects"("ownerId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "studio_projects_styleId_idx" ON "studio_projects"("styleId");

CREATE UNIQUE INDEX IF NOT EXISTS "project_artifacts_projectId_readyKey_key" ON "project_artifacts"("projectId", "readyKey");
CREATE INDEX IF NOT EXISTS "project_artifacts_projectId_idx" ON "project_artifacts"("projectId");

CREATE INDEX IF NOT EXISTS "studio_sessions_projectId_createdAt_idx" ON "studio_sessions"("projectId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "studio_messages_sessionId_createdAt_idx" ON "studio_messages"("sessionId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "user_styles" ADD CONSTRAINT "user_styles_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "studio_projects" ADD CONSTRAINT "studio_projects_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "project_artifacts" ADD CONSTRAINT "project_artifacts_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "studio_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "studio_sessions" ADD CONSTRAINT "studio_sessions_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "studio_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "studio_messages" ADD CONSTRAINT "studio_messages_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "studio_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
