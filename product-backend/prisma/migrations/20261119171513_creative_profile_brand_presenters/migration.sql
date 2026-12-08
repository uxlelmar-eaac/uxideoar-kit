-- AlterTable
ALTER TABLE "brand_kits" ADD COLUMN     "accentColor" TEXT,
ADD COLUMN     "defaultVoiceId" TEXT,
ADD COLUMN     "fontFamily" TEXT,
ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "primaryColor" TEXT;

-- AlterTable
ALTER TABLE "studio_projects" ADD COLUMN     "presenterId" TEXT,
ADD COLUMN     "templateId" TEXT,
ADD COLUMN     "vertical" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "vertical" TEXT NOT NULL DEFAULT 'general';

-- CreateTable
CREATE TABLE "presenters" (
    "id" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "voiceProvider" TEXT NOT NULL DEFAULT 'edge',
    "voiceId" TEXT NOT NULL,
    "portraitAssetId" INTEGER,
    "consentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "presenters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "presenters_ownerId_updatedAt_idx" ON "presenters"("ownerId", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "studio_projects_presenterId_idx" ON "studio_projects"("presenterId");

-- AddForeignKey
ALTER TABLE "studio_projects" ADD CONSTRAINT "studio_projects_presenterId_fkey" FOREIGN KEY ("presenterId") REFERENCES "presenters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presenters" ADD CONSTRAINT "presenters_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
