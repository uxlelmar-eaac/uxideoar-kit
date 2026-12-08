-- CreateEnum
CREATE TYPE "ModuleAccessLevel" AS ENUM ('NONE', 'USER', 'ADMIN');

-- CreateTable
CREATE TABLE "UserModuleGrant" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "moduleId" TEXT NOT NULL,
    "level" "ModuleAccessLevel" NOT NULL,
    "grantedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserModuleGrant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserModuleGrant_moduleId_idx" ON "UserModuleGrant"("moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "UserModuleGrant_userId_moduleId_key" ON "UserModuleGrant"("userId", "moduleId");

-- AddForeignKey
ALTER TABLE "UserModuleGrant" ADD CONSTRAINT "UserModuleGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
