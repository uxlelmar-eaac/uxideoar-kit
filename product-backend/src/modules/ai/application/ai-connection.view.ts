import type { AiProvider, ScriptConnectionChoice } from '../domain/ai-provider';
import type { AiConnectionRecord } from '../infrastructure/ai-connection.repository';

/** What the panel sees: the provider and whether it is connected. Never the key. */
export type AiScriptSelection = 'chosen' | 'automatic';
export type AiImageSelection = 'automatic';

export interface AiProviderView extends AiProvider {
  readonly connected: boolean;
  readonly status: string | null;
  readonly model: string | null;
  readonly keyHint: string | null;
  readonly lastError: string | null;
  /** What the studio will use. `automatic` is the first valid key when nobody picked a slot. */
  readonly scriptSelection: AiScriptSelection | null;
  readonly scriptSlotSaved: boolean;
  readonly imageSelection: AiImageSelection | null;
  /** OAuth only: the signed-in account. */
  readonly oauthAccount: string | null;
  /** OAuth only: false while the deployment lacks its OAuth client. */
  readonly oauthReady: boolean;
}

export interface AiVerifyResult {
  readonly status: 'OK' | 'INVALID' | 'UNSUPPORTED';
  readonly message: string;
}

/** Where the OAuth callback sends the browser back. Never carries a token. */
export type AiOAuthOutcome =
  | { readonly ok: true; readonly providerId: string }
  | { readonly ok: false; readonly reason: string };

export function toProviderView(
  provider: AiProvider,
  rows: readonly AiConnectionRecord[],
  choice: ScriptConnectionChoice,
  imageProviderId: string | null,
  oauthReady: boolean,
): AiProviderView {
  const connection = rows.find(row => row.providerId === provider.id);
  const scriptSelection =
    choice.kind === 'key' && choice.providerId === provider.id
      ? connection?.scriptSlot
        ? 'chosen'
        : 'automatic'
      : null;
  return {
    ...provider,
    // A local server is wherever the user said it is, not the catalog default.
    baseUrl:
      provider.authKind === 'local' && connection
        ? connection.baseUrl
        : provider.baseUrl,
    connected: connection !== undefined,
    status: connection?.status ?? null,
    model: connection?.model ?? null,
    keyHint:
      connection?.secretCipher &&
      provider.authKind !== 'oauth' &&
      provider.authKind !== 'subscription'
        ? '••••'
        : null,
    lastError: connection?.lastError ?? null,
    scriptSelection,
    scriptSlotSaved: connection?.scriptSlot ?? false,
    imageSelection: imageProviderId === provider.id ? 'automatic' : null,
    oauthAccount: connection?.oauthSubject ?? null,
    oauthReady: provider.authKind === 'oauth' && oauthReady,
  };
}
