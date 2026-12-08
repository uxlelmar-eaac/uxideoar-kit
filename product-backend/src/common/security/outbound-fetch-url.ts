/** SSRF-safe checks for user-supplied URLs fetched by the server. */

export class OutboundFetchUrlError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'OutboundFetchUrlError';
  }
}

const MAX_URL_LENGTH = 2048;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata',
]);

/** True for IPv4 loopback, private, link-local, and CGNAT ranges. */
export function isBlockedIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isBlockedIpv6(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === '::1') return true;
  if (host.startsWith('fc') || host.startsWith('fd')) return true;
  if (host.startsWith('fe80')) return true;
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (isBlockedIpv4(host)) return true;
  if (host.includes(':') && isBlockedIpv6(host)) return true;
  return false;
}

/**
 * Validates a user-supplied URL for outbound fetch.
 * Rejects non-http(s), credentials, oversized URLs, and private/metadata hosts.
 */
export function assertOutboundFetchUrl(raw: string): string {
  const value = raw.trim();
  if (value.length === 0 || value.length > MAX_URL_LENGTH) {
    throw new OutboundFetchUrlError('url_invalid', 'URL is invalid.');
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new OutboundFetchUrlError('url_invalid', 'URL is invalid.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new OutboundFetchUrlError(
      'url_protocol',
      'Only http or https URLs are allowed.',
    );
  }
  if (parsed.username || parsed.password) {
    throw new OutboundFetchUrlError(
      'url_credentials',
      'URL must not include credentials.',
    );
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new OutboundFetchUrlError(
      'url_blocked_host',
      'That address cannot be researched.',
    );
  }
  return parsed.toString();
}
