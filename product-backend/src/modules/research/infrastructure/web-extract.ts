import {
  assertOutboundFetchUrl,
  OutboundFetchUrlError,
} from '../../../common/security/outbound-fetch-url';
import { extractWithReadability } from './readability-extract';

/** Studio research keeps a short excerpt per page; the workshop reads much more. */
export const STUDIO_PAGE_TEXT_BUDGET = 4000;
export const WORKSHOP_PAGE_TEXT_BUDGET = 20_000;
const FETCH_TIMEOUT_MS = 12_000;
export const OUTBOUND_USER_AGENT = 'UxideoarStudio/1.0';

export type SourceExcerpt = {
  url: string;
  title: string;
  tema: string;
  texto: string;
  error?: string;
};

function metaContent(html: string, names: string[]): string {
  for (const name of names) {
    const prop = new RegExp(
      `<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']+)["']`,
      'i',
    );
    const propAlt = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${name}["']`,
      'i',
    );
    const match = html.match(prop) ?? html.match(propAlt);
    if (match?.[1]) return decodeHtml(match[1].trim());
  }
  return '';
}

export function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPageMaterialHeuristic(
  html: string,
  url: string,
  textBudget = STUDIO_PAGE_TEXT_BUDGET,
): Omit<SourceExcerpt, 'url' | 'error'> {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title =
    decodeHtml(titleMatch?.[1] ?? '') ||
    metaContent(html, ['og:title', 'twitter:title']) ||
    url;
  const description =
    metaContent(html, [
      'og:description',
      'description',
      'twitter:description',
    ]) || '';
  const body = stripHtml(html).slice(0, textBudget);
  const texto = [description, body]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, textBudget);
  const tema = title.slice(0, 200) || url;
  return { title: title.slice(0, 300), tema, texto };
}

/** Prefers Readability article extract; falls back to meta/strip heuristics. */
export function extractPageMaterial(
  html: string,
  url: string,
  textBudget = STUDIO_PAGE_TEXT_BUDGET,
): Omit<SourceExcerpt, 'url' | 'error'> {
  const article = extractWithReadability(html, url);
  if (article) {
    const title = article.title || url;
    const texto = [article.excerpt, article.textContent]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, textBudget);
    return {
      title: title.slice(0, 300),
      tema: title.slice(0, 200) || url,
      texto,
    };
  }
  return extractPageMaterialHeuristic(html, url, textBudget);
}

const errorMessage = (error: unknown): string =>
  error instanceof OutboundFetchUrlError
    ? error.message
    : error instanceof Error
      ? error.message
      : 'fetch failed';

const MAX_REDIRECTS = 3;

/**
 * GET a public URL. Redirects are followed by hand so every hop passes the
 * SSRF check again; `fetch` would follow them blindly.
 */
export async function fetchPublic(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ response: Response; finalUrl: string }> {
  let current = assertOutboundFetchUrl(url);
  for (let hop = 0; ; hop += 1) {
    const response = await fetch(current, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: 'manual',
      headers: { 'User-Agent': OUTBOUND_USER_AGENT, ...headers },
    });
    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !location) {
      return { response, finalUrl: current };
    }
    if (hop >= MAX_REDIRECTS) throw new Error('Too many redirects.');
    current = assertOutboundFetchUrl(new URL(location, current).toString());
  }
}

/** Fetches one public page (SSRF-checked on every redirect) and extracts its text. */
export async function fetchSource(
  url: string,
  textBudget = STUDIO_PAGE_TEXT_BUDGET,
): Promise<SourceExcerpt> {
  try {
    const { response, finalUrl } = await fetchPublic(url);
    if (!response.ok) {
      return {
        url: finalUrl,
        title: finalUrl,
        tema: finalUrl,
        texto: '',
        error: `HTTP ${response.status}`,
      };
    }
    const html = await response.text();
    return {
      url: finalUrl,
      ...extractPageMaterial(html, finalUrl, textBudget),
    };
  } catch (error) {
    return {
      url,
      title: url,
      tema: url,
      texto: '',
      error: errorMessage(error),
    };
  }
}
