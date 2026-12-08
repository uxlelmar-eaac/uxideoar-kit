'use client';

import { Badge, Button, Card, type BadgeTone, Input } from '@/common/ui';
import { useState, type CSSProperties } from 'react';
import {
  HiCheckCircle,
  HiExclamationTriangle,
  HiOutlineArrowTopRightOnSquare,
} from 'react-icons/hi2';
import type { AiProvider } from '../api/ai-connections.api';
import { aiConnectionsCopy, aiServerText } from '../i18n/aiConnections.es';
import { aiCapabilitiesOf, aiCapabilityFrameStyle } from '../lib/aiCapabilities';
import capabilityStyles from '../styles/AiCapabilities.module.css';
import styles from '../styles/AiConnections.module.css';
import { AiCapabilityTags } from './AiCapabilityLegend';
import AiLocalServerFields, { EMPTY_LOCAL_SERVER, type AiLocalServerDraft } from './AiLocalServerFields';
import AiOAuthProjectPicker from './AiOAuthProjectPicker';

const STATUS_LABEL: Record<string, string> = {
  OK: aiConnectionsCopy.statusOk,
  INVALID: aiConnectionsCopy.statusInvalid,
  UNVERIFIED: aiConnectionsCopy.statusUnverified,
  PENDING_PROJECT: aiConnectionsCopy.statusPendingProject,
};

const STATUS_TONE: Record<string, BadgeTone> = {
  OK: 'success',
  INVALID: 'danger',
  UNVERIFIED: 'warning',
  PENDING_PROJECT: 'warning',
};

/** Brand shown on the sign-in button of each OAuth provider. */
const SIGN_IN_BRAND: Record<string, string> = { google: 'Google' };

interface AiProviderCardProps {
  provider: AiProvider;
  label: string;
  description: string;
  draft: string;
  message?: string;
  isBusy: boolean;
  connectPending: boolean;
  verifyPending: boolean;
  onDraft: (value: string) => void;
  localServer?: AiLocalServerDraft;
  onLocalServer?: (next: AiLocalServerDraft) => void;
  onConnect: () => void;
  onVerify: () => void;
  onDisconnect: () => void;
  onUseForScripts: () => void;
  signInPending: boolean;
  onSignIn: () => void;
  onSaveProject: (projectId: string, location: string) => void;
}

/** One provider: a key the user can save and promote to the script slot. */
export default function AiProviderCard({
  provider,
  label,
  description,
  draft,
  message,
  isBusy,
  connectPending,
  verifyPending,
  onDraft,
  localServer = EMPTY_LOCAL_SERVER,
  onLocalServer,
  onConnect,
  onVerify,
  onDisconnect,
  onUseForScripts,
  signInPending,
  onSignIn,
  onSaveProject,
}: AiProviderCardProps) {
  const [changingProject, setChangingProject] = useState(false);
  const isOAuth = provider.authKind === 'oauth';
  const isLocal = provider.authKind === 'local';
  const pendingProject = isOAuth && provider.connected && provider.status === 'PENDING_PROJECT';
  const showPicker = isOAuth && provider.connected && (pendingProject || changingProject);
  const visibleMessage =
    message ?? (provider.lastError ? aiServerText(provider.lastError) : undefined);
  const canUseForScripts =
    provider.connected &&
    (provider.capability ?? 'text') === 'text' &&
    provider.scriptSelection !== 'chosen' &&
    (provider.keyHint !== null || isLocal || (isOAuth && !pendingProject));
  // A local server has no key: its address is what identifies the connection.
  const credential = isOAuth
    ? (provider.oauthAccount ?? aiConnectionsCopy.statusOff)
    : isLocal
      ? (provider.baseUrl ?? aiConnectionsCopy.statusOff)
      : (provider.keyHint ?? aiConnectionsCopy.statusOff);
  const detail = provider.connected
    ? `${credential} · ${provider.model ?? provider.defaultModel ?? ''}`
    : '';
  const steps = provider.setupSteps ?? [];
  const capabilities = aiCapabilitiesOf(provider);

  return (
    <Card
      as="li"
      className={`${styles.card} ${capabilityStyles.framed}`}
      data-frames={Math.min(capabilities.length, 3)}
      style={aiCapabilityFrameStyle(capabilities) as CSSProperties}
      variant={provider.scriptSelection === 'chosen' ? 'selected' : 'surface'}
    >
      <div className={styles.cardHead}>
        <div className={styles.cardText}>
          <span className={styles.name}>{label}</span>
          <span className={styles.description}>{description}</span>
        </div>
        <Badge tone={provider.connected ? (STATUS_TONE[provider.status ?? 'UNVERIFIED'] ?? 'neutral') : 'neutral'}>
          {provider.connected ? STATUS_LABEL[provider.status ?? 'UNVERIFIED'] : aiConnectionsCopy.statusOff}
        </Badge>
      </div>

      <AiCapabilityTags capabilities={capabilities} />

      {detail.length > 0 && <p className={styles.planNote}>{detail}</p>}

      <div className={styles.roles}>
        {provider.scriptSelection === 'chosen' && (
          <Badge tone="brand">{aiConnectionsCopy.roleScripts}</Badge>
        )}
        {provider.scriptSelection === 'automatic' && (
          <Badge tone="brand" emphasis="outline">{aiConnectionsCopy.roleScriptsAutomatic}</Badge>
        )}
        {provider.imageSelection === 'automatic' && (
          <Badge tone="accent" emphasis="outline">{aiConnectionsCopy.roleImages}</Badge>
        )}
      </div>

      {showPicker && (
        <AiOAuthProjectPicker
          isBusy={isBusy}
          onSave={(projectId, location) => {
            setChangingProject(false);
            onSaveProject(projectId, location);
          }}
          providerId={provider.id}
        />
      )}

      {provider.connected && (
        <div className={styles.actions}>
          {!pendingProject && (
            <Button variant="secondary" size="sm" disabled={isBusy} onClick={onVerify}>
              {verifyPending ? aiConnectionsCopy.verifying : aiConnectionsCopy.verify}
            </Button>
          )}
          {canUseForScripts && (
            <Button variant="secondary" size="sm" disabled={isBusy} onClick={onUseForScripts}>
              {aiConnectionsCopy.useForScripts}
            </Button>
          )}
          {isOAuth && !pendingProject && !changingProject && (
            <Button variant="secondary" size="sm" disabled={isBusy} onClick={() => setChangingProject(true)}>
              {aiConnectionsCopy.changeProject}
            </Button>
          )}
          <Button variant="danger" size="sm" disabled={isBusy} onClick={onDisconnect}>
            {aiConnectionsCopy.disconnect}
          </Button>
        </div>
      )}

      {!provider.connected && steps.length > 0 && (
        <details className={styles.howTo}>
          <summary>{aiConnectionsCopy.howToGetKey}</summary>
          <ol className={styles.steps}>
            {steps.map(step => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      )}

      {!provider.connected && isOAuth && (
        <div className={styles.actions}>
          {provider.oauthReady ? (
            <Button variant="primary" size="sm" disabled={isBusy || signInPending} onClick={onSignIn}>
              {signInPending
                ? aiConnectionsCopy.signingIn
                : aiConnectionsCopy.signIn(SIGN_IN_BRAND[provider.id] ?? provider.name)}
            </Button>
          ) : (
            <p className={styles.hint}>{aiConnectionsCopy.oauthUnavailable}</p>
          )}
          <a className={styles.docs} href={provider.docsUrl} rel="noreferrer" target="_blank">
            {aiConnectionsCopy.getKey}
            <HiOutlineArrowTopRightOnSquare aria-hidden />
          </a>
        </div>
      )}

      {!provider.connected && !isOAuth && (
        <div className={styles.actions}>
          {isLocal && onLocalServer && (
            <AiLocalServerFields onChange={onLocalServer} provider={provider} value={localServer} />
          )}
          {!isLocal && (
            <div className={styles.keyField}>
              <Input
                className={styles.input}
                hideLabel
                label={aiConnectionsCopy.keyPlaceholder(provider.keyPrefix)}
                onChange={event => onDraft(event.target.value)}
                placeholder={aiConnectionsCopy.keyPlaceholder(provider.keyPrefix)}
                type="password"
                value={draft}
              />
            </div>
          )}
          <Button variant="primary" size="sm" disabled={isBusy} onClick={onConnect}>
            {connectPending ? aiConnectionsCopy.connecting : aiConnectionsCopy.connect}
          </Button>
          <a className={styles.docs} href={provider.docsUrl} rel="noreferrer" target="_blank">
            {aiConnectionsCopy.getKey}
            <HiOutlineArrowTopRightOnSquare aria-hidden />
          </a>
        </div>
      )}

      {provider.scriptSlotSaved && provider.status === 'INVALID' && (
        <p className={styles.hint}>{aiConnectionsCopy.slotIgnored}</p>
      )}

      {visibleMessage && (
        <p className={styles.feedback}>
          {provider.status === 'INVALID' ? (
            <HiExclamationTriangle aria-hidden />
          ) : (
            <HiCheckCircle aria-hidden />
          )}
          {visibleMessage}
        </p>
      )}
    </Card>
  );
}
