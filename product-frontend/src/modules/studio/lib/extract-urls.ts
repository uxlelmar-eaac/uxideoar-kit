const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

export const MAX_TOPIC_URLS = 5;

/** Pull http(s) URLs from free text; dedupe; trim trailing punctuation. */
export function extractUrls(
  text: string,
  limit = MAX_TOPIC_URLS,
): string[] {
  const found = text.match(URL_RE) ?? [];
  const cleaned = found.map((raw) =>
    raw.replace(/[.,;:!?)]+$/g, '').trim(),
  );
  const unique: string[] = [];
  for (const url of cleaned) {
    if (!url || unique.includes(url)) continue;
    unique.push(url);
    if (unique.length >= limit) break;
  }
  return unique;
}

export function countUrls(text: string): number {
  return extractUrls(text).length;
}
