-- Visual style of the render (holograma, acuarela…); null keeps the look colour.
ALTER TABLE "render_jobs" ADD COLUMN IF NOT EXISTS "visualStyleId" TEXT;
