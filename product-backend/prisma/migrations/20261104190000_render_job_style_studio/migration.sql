-- Render jobs linked to studio style/project (schema was ahead via push).
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "styleId" TEXT;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "studioProjectId" TEXT;
CREATE INDEX IF NOT EXISTS "render_jobs_styleId_idx" ON "render_jobs"("styleId");
CREATE INDEX IF NOT EXISTS "render_jobs_studioProjectId_idx" ON "render_jobs"("studioProjectId");
