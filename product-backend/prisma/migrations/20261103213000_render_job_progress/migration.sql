-- Avance del render: la pantalla lo sigue en vivo.
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "progress" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "stage" TEXT NOT NULL DEFAULT 'queued';
