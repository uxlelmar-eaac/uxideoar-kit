/**
 * SQL transaccional de `reset-data`, exacto según el esquema de
 * `uxideoar-backend/prisma/schema.prisma`. Reglas:
 * - `TRUNCATE ... RESTART IDENTITY CASCADE` en tablas de datos de usuario.
 * - `subtitle_styles`: solo se borran los personalizados (`"systemKey" IS NULL`);
 *   los de sistema se conservan (el backend los re-verifica al arrancar).
 * - `users`: `keepRootUser` decide si se conservan los ROOT (el seed de arranque
 *   recrea el ROOT desde el `.env` si se borró).
 * - `_prisma_migrations` JAMÁS se toca: las migraciones no se pierden.
 */

const TRUNCATED_TABLES = [
  'audit_logs',
  'render_jobs',
  'render_artifacts',
  'user_module_grants',
  'user_ai_connections',
  'user_assets',
  'asset_folders',
  'user_styles',
  'studio_projects',
  'research',
  'scripts',
  'script_versions',
  'script_messages',
  'audio_tracks',
  'storyboards',
  'storyboard_versions',
  'audio_takes',
  'audio_cues',
  'audio_track_versions',
  'videos',
  'video_cuts',
  'brand_kits',
  'scene_clips',
  'research_sources',
  'research_messages',
  'project_artifacts',
  'studio_sessions',
  'studio_messages',
  'presenters',
  'voice_profiles',
  'library_folders',
  'avatars',
  'avatar_shots',
  'avatar_overlays',
  'subtitle_fonts',
  'subtitle_emphasis',
  'subtitle_reapply_requests',
  '"UserThemeConfig"',
  '"UserSidebarConfig"',
  '"EmailVerificationCode"',
  '"RefreshToken"',
] as const;

export const buildResetSql = (keepRootUser: boolean): string => `BEGIN;

TRUNCATE TABLE
  ${TRUNCATED_TABLES.join(',\n  ')}

RESTART IDENTITY CASCADE;

-- Estilos de subtítulos personalizados; los de sistema (systemKey NOT NULL) se conservan.
DELETE FROM subtitle_styles WHERE "systemKey" IS NULL;

-- Usuarios: se conservan los ROOT o se borran todos (el seed recrea el ROOT).
DELETE FROM users WHERE role <> 'ROOT';
${keepRootUser ? '' : 'DELETE FROM users;'}

COMMIT;`;

/** SQL del reset completo (keepRootUser = false) para `--no-keep-root`. */
export const RESET_CONFIRM_PHRASE = 'BORRAR DATOS';
