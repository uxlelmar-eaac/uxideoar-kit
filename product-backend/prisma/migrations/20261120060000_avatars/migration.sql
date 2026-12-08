-- AlterEnum
ALTER TYPE "LibrarySection" ADD VALUE 'AVATAR';

-- CreateTable
CREATE TABLE "avatars" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "framing" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "stylePreset" TEXT,
    "styleRefPath" TEXT,
    "stylePrompt" TEXT,
    "styleFromBrand" BOOLEAN NOT NULL DEFAULT false,
    "seed" INTEGER,
    "anchorSlot" TEXT NOT NULL DEFAULT 'frontal',
    "anchorShotId" TEXT,
    "templateId" TEXT NOT NULL DEFAULT 'default',
    "sourcePaths" JSONB NOT NULL DEFAULT '[]',
    "projectId" TEXT,
    "consentAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'draft',
    "archivedAt" TIMESTAMP(3),
    "folderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "avatars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avatar_shots" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "note" TEXT,
    "provider" TEXT,
    "costUsd" DECIMAL(10,4),
    "seed" INTEGER,
    "path" TEXT,
    "similarity" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "validation" JSONB,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "avatar_shots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avatar_overlays" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "renderJobId" TEXT NOT NULL,
    "avatarId" TEXT,
    "placement" TEXT NOT NULL,
    "scale" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "jitter" BOOLEAN NOT NULL DEFAULT true,
    "segments" JSONB NOT NULL,
    "outputPath" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "avatar_overlays_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "avatars_ownerId_updatedAt_idx" ON "avatars"("ownerId", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "avatars_folderId_idx" ON "avatars"("folderId");

-- CreateIndex
CREATE INDEX "avatar_shots_status_updatedAt_idx" ON "avatar_shots"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "avatar_shots_avatarId_slot_key" ON "avatar_shots"("avatarId", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "avatar_overlays_renderJobId_key" ON "avatar_overlays"("renderJobId");

-- CreateIndex
CREATE INDEX "avatar_overlays_ownerId_idx" ON "avatar_overlays"("ownerId");

-- AddForeignKey
ALTER TABLE "avatars" ADD CONSTRAINT "avatars_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avatars" ADD CONSTRAINT "avatars_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "studio_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avatars" ADD CONSTRAINT "avatars_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avatar_shots" ADD CONSTRAINT "avatar_shots_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "avatars"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avatar_overlays" ADD CONSTRAINT "avatar_overlays_renderJobId_fkey" FOREIGN KEY ("renderJobId") REFERENCES "render_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avatar_overlays" ADD CONSTRAINT "avatar_overlays_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "avatars"("id") ON DELETE SET NULL ON UPDATE CASCADE;

