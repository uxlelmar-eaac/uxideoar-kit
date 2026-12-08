-- One connection per user can be the script slot. Existing rows stay unselected.
ALTER TABLE "user_ai_connections" ADD COLUMN "scriptSlot" BOOLEAN NOT NULL DEFAULT false;
