import { extractUrls, MAX_TOPIC_URLS } from './extract-urls';

/**
 * When the composer has 2+ URLs, each URL becomes its own studio project topic.
 * Single URL or plain text → one topic (unchanged).
 */
export function topicsForUrlBatch(content: string): string[] {
  const urls = extractUrls(content, MAX_TOPIC_URLS);
  if (urls.length < 2) {
    const trimmed = content.trim();
    return trimmed ? [trimmed] : [];
  }
  return urls;
}

export function isUrlBatch(content: string): boolean {
  return extractUrls(content).length >= 2;
}
