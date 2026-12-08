/**
 * Value for Express `trust proxy`, from `TRUST_PROXY`.
 *
 * The browser reaches the API through the Next server (rewrites), so the
 * socket is the frontend: loopback when both run on one host, a private
 * address when they are separate containers. Without trusting that hop, every
 * client shares the frontend's IP and one rate-limit bucket.
 *
 * Accepts a hop count (`1`) or Express names/CIDRs (`loopback, uniquelocal`).
 */
export const DEFAULT_TRUST_PROXY = 'loopback';

export const trustProxySetting = (raw: string | undefined): string | number => {
  const value = (raw ?? '').trim();
  if (!value) return DEFAULT_TRUST_PROXY;
  return /^\d+$/.test(value) ? Number(value) : value;
};
