-- Escenas del guion: una idea por cuadro, con su propio fondo.
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "scenes" JSONB;
