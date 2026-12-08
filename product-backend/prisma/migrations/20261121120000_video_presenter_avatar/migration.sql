-- AlterTable
ALTER TABLE "videos" ADD COLUMN "presenterId" TEXT,
ADD COLUMN "avatarId" TEXT;

-- CreateIndex
CREATE INDEX "videos_presenterId_idx" ON "videos"("presenterId");

-- CreateIndex
CREATE INDEX "videos_avatarId_idx" ON "videos"("avatarId");

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_presenterId_fkey" FOREIGN KEY ("presenterId") REFERENCES "presenters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "avatars"("id") ON DELETE SET NULL ON UPDATE CASCADE;
