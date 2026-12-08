/*
  Warnings:

  - You are about to drop the `UserModuleGrant` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "UserModuleGrant" DROP CONSTRAINT "UserModuleGrant_userId_fkey";

-- DropTable
DROP TABLE "UserModuleGrant";

-- CreateTable
CREATE TABLE "user_module_grants" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "moduleId" TEXT NOT NULL,
    "level" "ModuleAccessLevel" NOT NULL,
    "grantedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_module_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_module_grants_moduleId_idx" ON "user_module_grants"("moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "user_module_grants_userId_moduleId_key" ON "user_module_grants"("userId", "moduleId");

-- AddForeignKey
ALTER TABLE "user_module_grants" ADD CONSTRAINT "user_module_grants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
