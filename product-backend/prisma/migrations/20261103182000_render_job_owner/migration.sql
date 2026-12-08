-- Dueño del trabajo de render: sin esta columna cualquier usuario autenticado
-- veía y descargaba los videos de todos.
ALTER TABLE "render_jobs" ADD COLUMN "ownerId" INTEGER;

CREATE INDEX "render_jobs_ownerId_createdAt_idx" ON "render_jobs"("ownerId", "createdAt" DESC);

ALTER TABLE "render_jobs"
  ADD CONSTRAINT "render_jobs_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Los trabajos históricos quedan en manos del ROOT principal.
UPDATE "render_jobs"
   SET "ownerId" = (SELECT id FROM "users" WHERE role = 'ROOT' ORDER BY id LIMIT 1)
 WHERE "ownerId" IS NULL;
