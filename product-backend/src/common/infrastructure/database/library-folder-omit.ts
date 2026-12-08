/**
 * Models whose `folderId` column comes from the `library_folders` migration.
 *
 * Prisma selects every scalar column by default, so until that migration is
 * applied each list of the studio would fail with «column folderId does not
 * exist». The column is only read and written with raw SQL by
 * `LibraryFolderRepository`, which answers 503 while the migration is pending,
 * so the generated client leaves it out of every query.
 */
export const LIBRARY_FOLDER_MODELS = [
  'research',
  'script',
  'audioTrack',
  'storyboard',
  'video',
  'brandKit',
  'presenter',
] as const;

/**
 * Models created after `library_folders` with `folderId` in their own table:
 * the column exists whenever the model does, so nothing is omitted for them.
 */
export const MODELS_BORN_WITH_FOLDER = ['avatar', 'subtitleStyle'] as const;

export type LibraryFolderModel = (typeof LIBRARY_FOLDER_MODELS)[number];

export const LIBRARY_FOLDER_OMIT = Object.fromEntries(
  LIBRARY_FOLDER_MODELS.map(model => [model, { folderId: true }]),
) as Record<LibraryFolderModel, { folderId: true }>;

/**
 * Columns from `20261120230000_subtitle_styles` on older tables. Like
 * `folderId`, they are read and written only with raw SQL
 * (`SubtitleLinkRepository`), so videos and kits keep working before the
 * migration is applied.
 */
export const SUBTITLE_LINK_OMIT = {
  video: { subtitleStyleId: true, subtitleRanges: true, subtitleBurn: true },
  brandKit: { subtitleStyleId: true },
} as const;

/** The global `omit` of the Prisma client. */
export const PRISMA_DEFAULT_OMIT = {
  ...LIBRARY_FOLDER_OMIT,
  video: { folderId: true, ...SUBTITLE_LINK_OMIT.video },
  brandKit: { folderId: true, ...SUBTITLE_LINK_OMIT.brandKit },
} as const;
