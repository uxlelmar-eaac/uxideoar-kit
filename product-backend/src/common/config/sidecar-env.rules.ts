/**
 * A sidecar renderer reached without a token would run jobs for any container
 * on the shared network, and the GPU one spends real money. In production its
 * URL therefore needs a real token next to it.
 */
export const SIDECAR_TOKEN_PAIRS = [
  ['MOTION_RENDERER_URL', 'MOTION_RENDERER_TOKEN'],
  ['MANIM_RENDERER_URL', 'MANIM_RENDERER_TOKEN'],
  ['GPU_WORKER_URL', 'GPU_WORKER_TOKEN'],
  ['VOICE_CLONE_URL', 'VOICE_CLONE_TOKEN'],
  ['MATTE_URL', 'MATTE_TOKEN'],
] as const;

const MIN_SIDECAR_TOKEN_LENGTH = 24;

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/** `.env.example` ships `<MOTION_TOKEN>`-style placeholders. */
const isPlaceholderToken = (token: string): boolean =>
  token.startsWith('<') && token.endsWith('>');

export interface SidecarTokenIssue {
  readonly variable: string;
  readonly message: string;
}

export function findSidecarTokenIssues(
  env: Readonly<Record<string, unknown>>,
): SidecarTokenIssue[] {
  if (env.NODE_ENV !== 'production') return [];
  const issues: SidecarTokenIssue[] = [];
  for (const [urlVariable, tokenVariable] of SIDECAR_TOKEN_PAIRS) {
    if (!text(env[urlVariable])) continue;
    const token = text(env[tokenVariable]);
    if (token.length < MIN_SIDECAR_TOKEN_LENGTH || isPlaceholderToken(token)) {
      issues.push({
        variable: tokenVariable,
        message: `${tokenVariable} is required in production when ${urlVariable} is set (at least ${MIN_SIDECAR_TOKEN_LENGTH} characters, e.g. \`openssl rand -hex 24\`).`,
      });
    }
  }
  return issues;
}
