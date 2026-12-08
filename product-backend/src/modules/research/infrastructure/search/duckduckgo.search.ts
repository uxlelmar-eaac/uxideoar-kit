import { decodeHtml, OUTBOUND_USER_AGENT } from '../web-extract';
import { SEARCH_TIMEOUT_MS, type SearchHit } from './search-engine';

/** DuckDuckGo's no-JavaScript page. Best effort: it has no official API and may ask for a captcha. */
const DUCKDUCKGO_HTML_URL = 'https://html.duckduckgo.com/html/';

const RESULT_LINK =
  /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
const RESULT_SNIPPET =
  /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g;

const textOf = (html: string): string =>
  decodeHtml(html.replace(/<[^>]+>/g, ' '));

/** Result links come wrapped in a `/l/?uddg=` redirect; ads go through `y.js`. */
export function unwrapDuckDuckGoLink(href: string): string | null {
  try {
    const url = new URL(href, 'https://duckduckgo.com');
    if (url.hostname.endsWith('duckduckgo.com')) {
      if (url.pathname.startsWith('/y.js')) return null;
      const target = url.searchParams.get('uddg');
      return target && /^https?:\/\//.test(target) ? target : null;
    }
    return /^https?:$/.test(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

export function isDuckDuckGoChallenge(html: string): boolean {
  return /anomaly-modal|challenge-form|bots use DuckDuckGo/i.test(html);
}

export function parseDuckDuckGoHtml(html: string): SearchHit[] {
  if (isDuckDuckGoChallenge(html)) return [];
  const links = [...html.matchAll(RESULT_LINK)];
  const snippets = [...html.matchAll(RESULT_SNIPPET)].map(match =>
    textOf(match[1]),
  );
  const hits: SearchHit[] = [];
  links.forEach((match, index) => {
    const url = unwrapDuckDuckGoLink(decodeHtml(match[1]));
    if (!url) return;
    hits.push({
      title: textOf(match[2]).slice(0, 300) || url,
      url,
      snippet: (snippets[index] ?? '').slice(0, 500),
      origin: 'duckduckgo',
    });
  });
  return hits;
}

/** Region code in DuckDuckGo's `kl` format for a two-letter language. */
const regionFor = (language: string): string =>
  language === 'en' ? 'us-en' : 'mx-es';

export async function searchDuckDuckGo(
  query: string,
  language: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SearchHit[]> {
  const response = await fetchImpl(DUCKDUCKGO_HTML_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    headers: {
      'User-Agent': OUTBOUND_USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ q: query, kl: regionFor(language) }).toString(),
  });
  if (!response.ok) throw new Error(`DuckDuckGo ${response.status}`);
  return parseDuckDuckGoHtml(await response.text());
}
