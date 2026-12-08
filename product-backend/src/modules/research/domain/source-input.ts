/** What a single paste box turns into: a video, a page, or a note in the user's words. */
export type ClassifiedSourceInput =
  | { kind: 'YOUTUBE'; url: string; videoId: string }
  | { kind: 'URL'; url: string }
  | { kind: 'NOTE'; text: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
]);
const PATH_ID_PREFIXES = ['/shorts/', '/embed/', '/live/', '/v/'];

/** The 11-character id of a YouTube video link, or null for anything else. */
export function youtubeVideoId(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = url.pathname.slice(1).split('/')[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (url.pathname === '/watch') {
      candidate = url.searchParams.get('v');
    } else {
      const prefix = PATH_ID_PREFIXES.find(p => url.pathname.startsWith(p));
      candidate = prefix
        ? (url.pathname.slice(prefix.length).split('/')[0] ?? null)
        : null;
    }
  }
  return candidate && YOUTUBE_ID.test(candidate) ? candidate : null;
}

const SINGLE_URL = /^https?:\/\/\S+$/i;

export function classifySourceInput(raw: string): ClassifiedSourceInput | null {
  const value = raw.trim();
  if (!value) return null;
  if (SINGLE_URL.test(value)) {
    const videoId = youtubeVideoId(value);
    return videoId
      ? { kind: 'YOUTUBE', url: value, videoId }
      : { kind: 'URL', url: value };
  }
  return { kind: 'NOTE', text: value };
}

/** A note's title: its first line, shortened. */
export function noteTitle(text: string, maxChars = 80): string {
  const firstLine = text.trim().split('\n')[0]?.trim() ?? '';
  return firstLine.length > maxChars
    ? `${firstLine.slice(0, maxChars - 1)}…`
    : firstLine || 'Nota';
}
