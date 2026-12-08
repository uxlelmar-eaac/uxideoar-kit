import { decodeHtml, OUTBOUND_USER_AGENT } from './web-extract';

export interface CaptionTrack {
  readonly baseUrl: string;
  readonly languageCode: string;
  /** `asr` marks automatic captions. */
  readonly kind?: string;
}

export interface YoutubeTranscript {
  readonly title: string;
  readonly text: string;
  readonly languageCode: string;
  readonly automatic: boolean;
}

export class YoutubeTranscriptError extends Error {}

const FETCH_TIMEOUT_MS = 15_000;
const MAX_TRANSCRIPT_CHARS = 60_000;
const PREFERRED_LANGUAGES = ['es', 'en'];
/** The Android client still gets caption URLs that work without a proof-of-origin token. */
const ANDROID_CLIENT = { clientName: 'ANDROID', clientVersion: '20.10.38' };

type PlayerResponse = {
  videoDetails?: { title?: string };
  captions?: {
    playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrack[] };
  };
};

export function captionTracksOf(player: PlayerResponse | null): CaptionTrack[] {
  const tracks =
    player?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  return tracks.filter(track => Boolean(track.baseUrl && track.languageCode));
}

/** Human captions in a preferred language first, then automatic ones, then anything. */
export function pickCaptionTrack(
  tracks: readonly CaptionTrack[],
): CaptionTrack | null {
  const base = (code: string) => code.toLowerCase().split('-')[0];
  for (const automatic of [false, true]) {
    for (const language of PREFERRED_LANGUAGES) {
      const match = tracks.find(
        track =>
          base(track.languageCode) === language &&
          (track.kind === 'asr') === automatic,
      );
      if (match) return match;
    }
  }
  return tracks[0] ?? null;
}

/** Caption XML (classic `<text>` or srv3 `<p>`) to plain text. */
export function captionXmlToText(xml: string): string {
  const cues = [
    ...xml.matchAll(/<(?:text|p)\b[^>]*>([\s\S]*?)<\/(?:text|p)>/g),
  ].map(match => decodeHtml(match[1].replace(/<[^>]+>/g, ' ')));
  return cues.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

function playerFromWatchHtml(html: string): PlayerResponse | null {
  const match = html.match(
    /ytInitialPlayerResponse\s*=\s*(\{[\s\S]+?\})\s*;\s*(?:var|<\/script>)/,
  );
  if (!match) return null;
  try {
    return JSON.parse(match[1]) as PlayerResponse;
  } catch {
    return null;
  }
}

async function get(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      'User-Agent': OUTBOUND_USER_AGENT,
      'Accept-Language': 'es,en;q=0.8',
      ...(init.headers ?? {}),
    },
  });
}

async function androidPlayer(
  videoId: string,
  apiKey: string,
): Promise<PlayerResponse | null> {
  try {
    const response = await get(
      `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: { client: ANDROID_CLIENT }, videoId }),
      },
    );
    return response.ok ? ((await response.json()) as PlayerResponse) : null;
  } catch {
    return null;
  }
}

/** Transcript of a public YouTube video from its caption tracks. */
export async function fetchYoutubeTranscript(
  videoId: string,
): Promise<YoutubeTranscript> {
  const watch = await get(`https://www.youtube.com/watch?v=${videoId}&hl=es`);
  if (!watch.ok)
    throw new YoutubeTranscriptError(`YouTube respondió ${watch.status}.`);
  const html = await watch.text();
  const pagePlayer = playerFromWatchHtml(html);
  const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  const player =
    (apiKey ? await androidPlayer(videoId, apiKey) : null) ?? pagePlayer;
  const title =
    player?.videoDetails?.title ??
    pagePlayer?.videoDetails?.title ??
    `Video de YouTube ${videoId}`;
  const tracks = captionTracksOf(player).length
    ? captionTracksOf(player)
    : captionTracksOf(pagePlayer);
  const track = pickCaptionTrack(tracks);
  if (!track)
    throw new YoutubeTranscriptError(
      'El video no tiene subtítulos disponibles.',
    );
  const captions = await get(track.baseUrl);
  const text = captions.ok ? captionXmlToText(await captions.text()) : '';
  if (!text)
    throw new YoutubeTranscriptError(
      'No se pudo leer la transcripción del video.',
    );
  return {
    title,
    text: text.slice(0, MAX_TRANSCRIPT_CHARS),
    languageCode: track.languageCode,
    automatic: track.kind === 'asr',
  };
}
