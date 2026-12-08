-- CreateTable
CREATE TABLE "subtitle_reapply_requests" (
    "videoId" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subtitle_reapply_requests_pkey" PRIMARY KEY ("videoId")
);

-- CreateIndex
CREATE INDEX "subtitle_reapply_requests_requestedAt_idx" ON "subtitle_reapply_requests"("requestedAt");

-- AddForeignKey
ALTER TABLE "subtitle_reapply_requests" ADD CONSTRAINT "subtitle_reapply_requests_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

