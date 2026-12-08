import { createHash } from 'node:crypto';
import {
  GoogleGrantRevokedError,
  GoogleOAuthClient,
  createPkcePair,
  googleOAuthConfig,
} from './google-oauth.client';

const config = {
  clientId: 'cliente.apps.googleusercontent.com',
  clientSecret: 'secreto',
  redirectUri: 'http://localhost:4005/ai/oauth/google/callback',
};

describe('google-oauth.client', () => {
  it('needs the three variables or none', () => {
    expect(googleOAuthConfig({})).toBeNull();
    expect(googleOAuthConfig({ GOOGLE_OAUTH_CLIENT_ID: 'x', GOOGLE_OAUTH_CLIENT_SECRET: 'y' })).toBeNull();
    expect(
      googleOAuthConfig({
        GOOGLE_OAUTH_CLIENT_ID: config.clientId,
        GOOGLE_OAUTH_CLIENT_SECRET: config.clientSecret,
        GOOGLE_OAUTH_REDIRECT_URI: config.redirectUri,
      }),
    ).toEqual(config);
  });

  it('builds an offline, PKCE S256 authorize url', () => {
    const { verifier, challenge } = createPkcePair();
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));

    const url = new URL(new GoogleOAuthClient(config).buildAuthorizeUrl('estado', challenge));
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toContain('https://www.googleapis.com/auth/cloud-platform');
    expect(url.searchParams.get('state')).toBe('estado');
  });

  it('turns invalid_grant into a revoked-session error', async () => {
    const fetchImpl = jest.fn(
      async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }),
    );
    const client = new GoogleOAuthClient(config, fetchImpl as unknown as typeof fetch);
    await expect(client.refresh('1//viejo')).rejects.toBeInstanceOf(GoogleGrantRevokedError);
  });
});
