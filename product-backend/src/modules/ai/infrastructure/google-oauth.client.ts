import { createHash, randomBytes } from 'node:crypto';

/**
 * Google's official OAuth 2.0 for web servers, with PKCE.
 *
 * Only talks to Google endpoints; the caller decides what to store. Tokens are
 * returned in clear and must be encrypted before they reach the database.
 */

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const PROJECTS_URL = 'https://cloudresourcemanager.googleapis.com/v1/projects';

export const GOOGLE_OAUTH_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/cloud-platform',
] as const;

export interface GoogleOAuthConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
}

export interface GoogleTokens {
  readonly accessToken: string;
  readonly expiresAt: Date;
  /** Only on the first exchange (or with `prompt=consent`). */
  readonly refreshToken: string | null;
}

export interface GoogleProject {
  readonly projectId: string;
  readonly name: string;
}

/** Google said the refresh token no longer works: the user must sign in again. */
export class GoogleGrantRevokedError extends Error {
  constructor() {
    super('invalid_grant');
    this.name = 'GoogleGrantRevokedError';
  }
}

/** `null` while the deployment has not configured the three variables. */
export function googleOAuthConfig(env: NodeJS.ProcessEnv = process.env): GoogleOAuthConfig | null {
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim() ?? '';
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ?? '';
  const redirectUri = env.GOOGLE_OAUTH_REDIRECT_URI?.trim() ?? '';
  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }
  return { clientId, clientSecret, redirectUri };
}

/** PKCE pair: the verifier stays on the server, the challenge goes to Google. */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export class GoogleOAuthClient {
  constructor(
    private readonly config: GoogleOAuthConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  buildAuthorizeUrl(state: string, codeChallenge: string): string {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      response_type: 'code',
      scope: GOOGLE_OAUTH_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return `${AUTHORIZE_URL}?${params.toString()}`;
  }

  exchangeCode(code: string, codeVerifier: string): Promise<GoogleTokens> {
    return this.tokenRequest({
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      redirect_uri: this.config.redirectUri,
    });
  }

  refresh(refreshToken: string): Promise<GoogleTokens> {
    return this.tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  /** Best effort: a token Google already forgot is not an error for us. */
  async revoke(token: string): Promise<void> {
    await this.fetchImpl(REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined);
  }

  async email(accessToken: string): Promise<string | null> {
    const response = await this.fetchImpl(USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as { email?: unknown };
    return typeof body.email === 'string' ? body.email : null;
  }

  /** Active projects the signed-in account can see, sorted by name. */
  async listProjects(accessToken: string): Promise<GoogleProject[]> {
    const projects: GoogleProject[] = [];
    let pageToken: string | null = null;
    do {
      const url = new URL(PROJECTS_URL);
      url.searchParams.set('filter', 'lifecycleState:ACTIVE');
      url.searchParams.set('pageSize', '200');
      if (pageToken) {
        url.searchParams.set('pageToken', pageToken);
      }
      const response = await this.fetchImpl(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        throw new Error(`Google respondió ${response.status} al listar proyectos.`);
      }
      const body = (await response.json()) as {
        projects?: Array<{ projectId?: string; name?: string }>;
        nextPageToken?: string;
      };
      for (const project of body.projects ?? []) {
        if (project.projectId) {
          projects.push({ projectId: project.projectId, name: project.name ?? project.projectId });
        }
      }
      pageToken = body.nextPageToken ?? null;
    } while (pageToken && projects.length < 1000);
    return projects.sort((a, b) => a.name.localeCompare(b.name));
  }

  private async tokenRequest(params: Record<string, string>): Promise<GoogleTokens> {
    const response = await this.fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        ...params,
      }).toString(),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
      error?: string;
    };
    if (body.error === 'invalid_grant') {
      throw new GoogleGrantRevokedError();
    }
    if (!response.ok || !body.access_token) {
      throw new Error(`Google rechazó el intercambio de tokens (${body.error ?? response.status}).`);
    }
    return {
      accessToken: body.access_token,
      expiresAt: new Date(Date.now() + (body.expires_in ?? 3600) * 1000),
      refreshToken: body.refresh_token ?? null,
    };
  }
}
