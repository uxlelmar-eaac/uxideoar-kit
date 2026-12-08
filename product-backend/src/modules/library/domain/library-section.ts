import { BadRequestException } from '@nestjs/common';

/**
 * The studio sections whose items can be filed in library folders, keyed by
 * the path segment the API uses. Table and column names are fixed here so the
 * raw SQL that reads them never takes an identifier from the request.
 */
export const LIBRARY_SECTIONS = {
  research: {
    enumValue: 'RESEARCH',
    table: 'research',
    labelColumn: 'title',
    delegate: 'research',
  },
  scripts: {
    enumValue: 'SCRIPT',
    table: 'scripts',
    labelColumn: 'title',
    delegate: 'script',
  },
  'audio-tracks': {
    enumValue: 'AUDIO_TRACK',
    table: 'audio_tracks',
    labelColumn: 'title',
    delegate: 'audioTrack',
  },
  storyboards: {
    enumValue: 'STORYBOARD',
    table: 'storyboards',
    labelColumn: 'title',
    delegate: 'storyboard',
  },
  videos: {
    enumValue: 'VIDEO',
    table: 'videos',
    labelColumn: 'title',
    delegate: 'video',
  },
  'brand-kits': {
    enumValue: 'BRAND_KIT',
    table: 'brand_kits',
    labelColumn: 'name',
    delegate: 'brandKit',
  },
  presenters: {
    enumValue: 'PRESENTER',
    table: 'presenters',
    labelColumn: 'name',
    delegate: 'presenter',
  },
  avatars: {
    enumValue: 'AVATAR',
    table: 'avatars',
    labelColumn: 'name',
    delegate: 'avatar',
  },
  'subtitle-styles': {
    enumValue: 'SUBTITLE_STYLE',
    table: 'subtitle_styles',
    labelColumn: 'name',
    delegate: 'subtitleStyle',
  },
} as const;

export type LibrarySectionKey = keyof typeof LIBRARY_SECTIONS;
export type LibrarySection = (typeof LIBRARY_SECTIONS)[LibrarySectionKey];

export const LIBRARY_FOLDER_NAME_MAX = 60;
export const LIBRARY_ITEM_LABEL_MAX = 120;

export function parseLibrarySection(raw: string): LibrarySection {
  if (!Object.prototype.hasOwnProperty.call(LIBRARY_SECTIONS, raw)) {
    throw new BadRequestException({
      code: 'LIBRARY_SECTION_UNKNOWN',
      message: `Unknown library section: ${raw}`,
    });
  }
  return LIBRARY_SECTIONS[raw as LibrarySectionKey];
}
