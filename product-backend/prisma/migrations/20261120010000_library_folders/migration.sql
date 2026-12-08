-- CreateEnum
CREATE TYPE "LibrarySection" AS ENUM ('RESEARCH', 'SCRIPT', 'AUDIO_TRACK', 'STORYBOARD', 'VIDEO', 'BRAND_KIT', 'PRESENTER');

-- AlterTable
ALTER TABLE "audio_tracks" ADD COLUMN     "folderId" TEXT;

-- AlterTable
ALTER TABLE "brand_kits" ADD COLUMN     "folderId" TEXT;

-- AlterTable
ALTER TABLE "presenters" ADD COLUMN     "folderId" TEXT;

-- AlterTable
ALTER TABLE "research" ADD COLUMN     "folderId" TEXT;

-- AlterTable
ALTER TABLE "scripts" ADD COLUMN     "folderId" TEXT;

-- AlterTable
ALTER TABLE "storyboards" ADD COLUMN     "folderId" TEXT;

-- AlterTable
ALTER TABLE "videos" ADD COLUMN     "folderId" TEXT;

-- CreateTable
CREATE TABLE "library_folders" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "section" "LibrarySection" NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_folders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "library_folders_ownerId_section_idx" ON "library_folders"("ownerId", "section");

-- CreateIndex
CREATE INDEX "library_folders_parentId_idx" ON "library_folders"("parentId");

-- CreateIndex
CREATE INDEX "audio_tracks_folderId_idx" ON "audio_tracks"("folderId");

-- CreateIndex
CREATE INDEX "brand_kits_folderId_idx" ON "brand_kits"("folderId");

-- CreateIndex
CREATE INDEX "presenters_folderId_idx" ON "presenters"("folderId");

-- CreateIndex
CREATE INDEX "research_folderId_idx" ON "research"("folderId");

-- CreateIndex
CREATE INDEX "scripts_folderId_idx" ON "scripts"("folderId");

-- CreateIndex
CREATE INDEX "storyboards_folderId_idx" ON "storyboards"("folderId");

-- CreateIndex
CREATE INDEX "videos_folderId_idx" ON "videos"("folderId");

-- AddForeignKey
ALTER TABLE "research" ADD CONSTRAINT "research_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scripts" ADD CONSTRAINT "scripts_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_tracks" ADD CONSTRAINT "audio_tracks_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storyboards" ADD CONSTRAINT "storyboards_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_kits" ADD CONSTRAINT "brand_kits_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presenters" ADD CONSTRAINT "presenters_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_folders" ADD CONSTRAINT "library_folders_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_folders" ADD CONSTRAINT "library_folders_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

