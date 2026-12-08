import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';

export type ReadabilityArticle = {
  title: string;
  textContent: string;
  excerpt: string;
};

/**
 * Extracts main article content via Mozilla Readability.
 * Returns null when parsing fails or content is empty (caller falls back).
 */
export function extractWithReadability(
  html: string,
  url: string,
): ReadabilityArticle | null {
  try {
    const dom = new JSDOM(html, { url });
    const article = new Readability(dom.window.document).parse();
    if (!article) return null;
    const textContent = (article.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!textContent) return null;
    return {
      title: (article.title ?? '').trim(),
      textContent,
      excerpt: (article.excerpt ?? '').trim(),
    };
  } catch {
    return null;
  }
}
