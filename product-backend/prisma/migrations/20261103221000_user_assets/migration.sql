-- Biblioteca de material por usuario: imágenes de fondo.
CREATE TABLE "user_assets" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'IMAGE',
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "storedPath" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_assets_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "user_assets_userId_createdAt_idx" ON "user_assets"("userId", "createdAt" DESC);
ALTER TABLE "user_assets" ADD CONSTRAINT "user_assets_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
