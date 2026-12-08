-- AlterTable
ALTER TABLE "videos" ADD COLUMN "storyboardId" TEXT;

-- CreateIndex
CREATE INDEX "videos_storyboardId_idx" ON "videos"("storyboardId");

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_storyboardId_fkey" FOREIGN KEY ("storyboardId") REFERENCES "storyboards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
