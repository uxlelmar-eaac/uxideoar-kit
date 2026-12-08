-- AlterEnum
ALTER TYPE "LibrarySection" ADD VALUE 'SUBTITLE_STYLE';

-- AlterEnum
ALTER TYPE "RenderArtifactKind" ADD VALUE 'VIDEO_BASE';

-- AlterTable
ALTER TABLE "brand_kits" ADD COLUMN     "subtitleStyleId" TEXT;

-- AlterTable
ALTER TABLE "videos" ADD COLUMN     "subtitleBurn" BOOLEAN,
ADD COLUMN     "subtitleRanges" JSONB,
ADD COLUMN     "subtitleStyleId" TEXT;

-- CreateTable
CREATE TABLE "subtitle_styles" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER,
    "name" TEXT NOT NULL,
    "style" JSONB NOT NULL,
    "systemKey" TEXT,
    "baseSystemKey" TEXT,
    "folderId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subtitle_styles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subtitle_fonts" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "family" TEXT NOT NULL,
    "weight" INTEGER NOT NULL,
    "italic" BOOLEAN NOT NULL,
    "fileKey" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "rightsAck" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subtitle_fonts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subtitle_emphasis" (
    "renderJobId" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "marks" JSONB NOT NULL,
    "aiTextHash" TEXT,
    "aiMarks" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subtitle_emphasis_pkey" PRIMARY KEY ("renderJobId")
);

-- CreateIndex
CREATE UNIQUE INDEX "subtitle_styles_systemKey_key" ON "subtitle_styles"("systemKey");

-- CreateIndex
CREATE INDEX "subtitle_styles_ownerId_updatedAt_idx" ON "subtitle_styles"("ownerId", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "subtitle_styles_folderId_idx" ON "subtitle_styles"("folderId");

-- CreateIndex
CREATE UNIQUE INDEX "subtitle_styles_ownerId_baseSystemKey_key" ON "subtitle_styles"("ownerId", "baseSystemKey");

-- CreateIndex
CREATE UNIQUE INDEX "subtitle_fonts_ownerId_family_weight_italic_key" ON "subtitle_fonts"("ownerId", "family", "weight", "italic");

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_subtitleStyleId_fkey" FOREIGN KEY ("subtitleStyleId") REFERENCES "subtitle_styles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_kits" ADD CONSTRAINT "brand_kits_subtitleStyleId_fkey" FOREIGN KEY ("subtitleStyleId") REFERENCES "subtitle_styles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subtitle_styles" ADD CONSTRAINT "subtitle_styles_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subtitle_styles" ADD CONSTRAINT "subtitle_styles_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "library_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subtitle_fonts" ADD CONSTRAINT "subtitle_fonts_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subtitle_emphasis" ADD CONSTRAINT "subtitle_emphasis_renderJobId_fkey" FOREIGN KEY ("renderJobId") REFERENCES "render_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

