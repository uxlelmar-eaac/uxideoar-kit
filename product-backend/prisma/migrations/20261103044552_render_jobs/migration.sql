-- CreateEnum
CREATE TYPE "RenderJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RenderArtifactKind" AS ENUM ('VIDEO', 'THUMBNAIL', 'MANIFEST');

-- CreateTable
CREATE TABLE "render_jobs" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "status" "RenderJobStatus" NOT NULL DEFAULT 'QUEUED',
    "templateId" TEXT NOT NULL,
    "scriptText" TEXT NOT NULL,
    "voiceEnabled" BOOLEAN NOT NULL DEFAULT false,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "render_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "render_artifacts" (
    "id" TEXT NOT NULL,
    "renderJobId" TEXT NOT NULL,
    "kind" "RenderArtifactKind" NOT NULL,
    "relativePath" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "checksumSha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "render_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "render_jobs_status_createdAt_idx" ON "render_jobs"("status", "createdAt");

-- CreateIndex
CREATE INDEX "render_jobs_organizationId_idx" ON "render_jobs"("organizationId");

-- CreateIndex
CREATE INDEX "render_artifacts_renderJobId_idx" ON "render_artifacts"("renderJobId");

-- AddForeignKey
ALTER TABLE "render_artifacts" ADD CONSTRAINT "render_artifacts_renderJobId_fkey" FOREIGN KEY ("renderJobId") REFERENCES "render_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
