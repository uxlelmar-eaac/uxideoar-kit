-- Conexiones de IA por usuario: la llave se guarda cifrada con AES-256-GCM.
CREATE TABLE "user_ai_connections" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "providerId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'api_key',
    "secretCipher" TEXT,
    "baseUrl" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "lastVerifiedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "user_ai_connections_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_ai_connections_userId_providerId_key"
    ON "user_ai_connections"("userId", "providerId");
CREATE INDEX "user_ai_connections_providerId_idx" ON "user_ai_connections"("providerId");

ALTER TABLE "user_ai_connections"
    ADD CONSTRAINT "user_ai_connections_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
