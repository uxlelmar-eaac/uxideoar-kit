-- OAuth connections keep a cached access token and the signed-in account.
ALTER TABLE "user_ai_connections" ADD COLUMN "accessCipher" TEXT;
ALTER TABLE "user_ai_connections" ADD COLUMN "accessExpiresAt" TIMESTAMP(3);
ALTER TABLE "user_ai_connections" ADD COLUMN "oauthSubject" TEXT;
