import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { PENDING_PROJECT_STATUS, findAiProvider } from '../domain/ai-provider';
import {
  AiConnectionRepository,
  type AiConnectionRecord,
} from '../infrastructure/ai-connection.repository';
import {
  GoogleGrantRevokedError,
  GoogleOAuthClient,
  createPkcePair,
  type GoogleProject,
} from '../infrastructure/google-oauth.client';
import { SecretCipher } from '../infrastructure/secret-cipher';
import type { AiOAuthOutcome, AiVerifyResult } from './ai-connection.view';

const OAUTH_STATE_AUDIENCE = 'uxideoar.ai.oauth';
const OAUTH_STATE_TTL_SECONDS = 600;
/** Refresh a little before Google's expiry so a draft never starts with a dying token. */
const ACCESS_TOKEN_MARGIN_MS = 60_000;

interface OAuthStatePayload {
  readonly sub: number;
  readonly provider: string;
  /** PKCE verifier, encrypted: the state travels through the browser. */
  readonly pv: string;
  readonly n: string;
}

/** Google sign-in for Vertex: state, code exchange, projects and access tokens. */
export class AiOAuthFlow {
  constructor(
    private readonly repository: AiConnectionRepository,
    private readonly cipher: SecretCipher,
    private readonly fetchImpl: typeof fetch,
    private readonly google: GoogleOAuthClient | null,
  ) {}

  get isReady(): boolean {
    return this.google !== null;
  }

  start(userId: number, providerId: string): { authorizeUrl: string } {
    const google = this.requireOAuth(providerId);
    if (!this.cipher.isConfigured) {
      throw new ServiceUnavailableException(
        'El servidor no tiene AI_SECRET_KEY configurada para guardar la sesión.',
      );
    }
    const { verifier, challenge } = createPkcePair();
    const payload: OAuthStatePayload = {
      sub: userId,
      provider: providerId,
      pv: this.cipher.encrypt(verifier),
      n: randomBytes(12).toString('base64url'),
    };
    const state = jwt.sign(payload, this.stateSecret(), {
      audience: OAUTH_STATE_AUDIENCE,
      expiresIn: OAUTH_STATE_TTL_SECONDS,
    });
    return { authorizeUrl: google.buildAuthorizeUrl(state, challenge) };
  }

  async complete(code: string | undefined, state: string | undefined): Promise<AiOAuthOutcome> {
    if (!code || !state || !this.google) {
      return { ok: false, reason: 'oauth_cancelled' };
    }
    let payload: OAuthStatePayload;
    try {
      payload = jwt.verify(state, this.stateSecret(), {
        audience: OAUTH_STATE_AUDIENCE,
      }) as unknown as OAuthStatePayload;
    } catch {
      return { ok: false, reason: 'oauth_state_invalid' };
    }
    const provider = findAiProvider(payload.provider);
    if (!provider || provider.authKind !== 'oauth') {
      return { ok: false, reason: 'oauth_state_invalid' };
    }
    try {
      const tokens = await this.google.exchangeCode(code, this.cipher.decrypt(payload.pv));
      if (!tokens.refreshToken) {
        return { ok: false, reason: 'oauth_no_refresh_token' };
      }
      const email = await this.google.email(tokens.accessToken).catch(() => null);
      await this.repository.saveOAuthSignIn(payload.sub, {
        providerId: provider.id,
        refreshCipher: this.cipher.encrypt(tokens.refreshToken),
        accessCipher: this.cipher.encrypt(tokens.accessToken),
        accessExpiresAt: tokens.expiresAt,
        oauthSubject: email,
        model: provider.defaultModel ?? '',
        status: PENDING_PROJECT_STATUS,
      });
      return { ok: true, providerId: provider.id };
    } catch {
      return { ok: false, reason: 'oauth_exchange_failed' };
    }
  }

  async listProjects(userId: number, providerId: string): Promise<GoogleProject[]> {
    const google = this.requireOAuth(providerId);
    const connection = await this.repository.findForUser(userId, providerId);
    if (!connection) {
      throw new NotFoundException(`No hay conexión guardada para ${providerId}`);
    }
    const accessToken = await this.accessTokenFor(userId, connection);
    try {
      return await google.listProjects(accessToken);
    } catch (cause) {
      throw new BadRequestException({
        code: 'oauth_projects_failed',
        message: cause instanceof Error ? cause.message : 'No se pudieron leer tus proyectos.',
        details: { code: 'oauth_projects_failed' },
      });
    }
  }

  async revoke(row: AiConnectionRecord): Promise<void> {
    if (this.google && row.secretCipher) {
      await this.google.revoke(this.cipher.decrypt(row.secretCipher));
    }
  }

  /** A cached access token while it lives, otherwise a fresh one from the refresh token. */
  async accessTokenFor(userId: number, row: AiConnectionRecord): Promise<string> {
    if (
      row.accessCipher &&
      row.accessExpiresAt &&
      row.accessExpiresAt.getTime() - Date.now() > ACCESS_TOKEN_MARGIN_MS
    ) {
      return this.cipher.decrypt(row.accessCipher);
    }
    if (!this.google || !row.secretCipher) {
      throw new ServiceUnavailableException('El inicio de sesión con Google no está configurado.');
    }
    try {
      const tokens = await this.google.refresh(this.cipher.decrypt(row.secretCipher));
      await this.repository.saveAccessToken(
        userId,
        row.providerId,
        this.cipher.encrypt(tokens.accessToken),
        tokens.expiresAt,
      );
      return tokens.accessToken;
    } catch (cause) {
      if (cause instanceof GoogleGrantRevokedError) {
        await this.repository.markVerified(userId, row.providerId, 'oauth_revoked');
        throw new BadRequestException({
          code: 'oauth_revoked',
          message: 'Google cerró la sesión. Vuelve a iniciar sesión.',
          details: { code: 'oauth_revoked' },
        });
      }
      throw cause;
    }
  }

  /** One-token completion: proves the session, the project, billing and the API at once. */
  async verify(userId: number, row: AiConnectionRecord): Promise<AiVerifyResult> {
    if (row.status === PENDING_PROJECT_STATUS || !row.baseUrl) {
      return { status: 'INVALID', message: 'Elige un proyecto de Google Cloud para terminar.' };
    }
    let accessToken: string;
    try {
      accessToken = await this.accessTokenFor(userId, row);
    } catch {
      return { status: 'INVALID', message: 'Google cerró la sesión. Vuelve a iniciar sesión.' };
    }
    try {
      const response = await this.fetchImpl(`${row.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: row.model,
          messages: [{ role: 'user', content: 'ok' }],
          max_tokens: 1,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      const error = response.ok ? null : `Vertex AI respondió ${response.status}.`;
      await this.repository.markVerified(userId, row.providerId, error);
      return response.ok
        ? { status: 'OK', message: 'La conexión funciona.' }
        : { status: 'INVALID', message: error ?? 'La conexión no funciona.' };
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : String(cause);
      await this.repository.markVerified(userId, row.providerId, error);
      return { status: 'INVALID', message: `No se pudo contactar a Vertex AI: ${error}` };
    }
  }

  private requireOAuth(providerId: string): GoogleOAuthClient {
    const provider = findAiProvider(providerId);
    if (!provider || provider.authKind !== 'oauth') {
      throw new NotFoundException(`El proveedor ${providerId} no usa inicio de sesión.`);
    }
    if (!this.google) {
      throw new ServiceUnavailableException(
        'Este servidor no tiene configurado el inicio de sesión con Google.',
      );
    }
    return this.google;
  }

  private stateSecret(): string {
    const secret = process.env.JWT_SECRET ?? '';
    if (secret.length < 32) {
      throw new ServiceUnavailableException('JWT_SECRET no está configurado.');
    }
    return secret;
  }
}
