'use client';

import { Badge, Button, Input, Progress, Spinner } from '@/common/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { HiOutlineArrowTopRightOnSquare } from 'react-icons/hi2';
import type { AiProvider } from '../api/ai-connections.api';
import { useAiSubscriptionActionMutation, useAiSubscriptionQuery } from '../hooks/useAiConnections';
import { aiConnectionsCopy, aiFailureText } from '../i18n/aiConnections.es';
import { aiCapabilitiesOf, aiCapabilityFrameStyle } from '../lib/aiCapabilities';
import capabilityStyles from '../styles/AiCapabilities.module.css';
import styles from '../styles/AiSubscription.module.css';
import { AiCapabilityTags } from './AiCapabilityLegend';
import AiSubscriptionRisk from './AiSubscriptionRisk';

const copy = aiConnectionsCopy.subscription;
/** How long the pre-opened tab waits for the sign-in link before it closes. */
const TAB_WAIT_MS = 30_000;

interface AiSubscriptionCardProps {
  provider: AiProvider;
  isBusy: boolean;
  message?: string;
  onUseForScripts: () => void;
}

const resetsLabel = (iso: string | null): string | null => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : copy.resets(date.toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }));
};

/**
 * One subscription, as Sloth shows it: sign in with the vendor's own page,
 * then the account, its plan and its limits. The official agent is fetched
 * the first time, behind the same button.
 */
export default function AiSubscriptionCard({
  provider,
  isBusy,
  message,
  onUseForScripts,
}: AiSubscriptionCardProps) {
  const subscription = useAiSubscriptionQuery(provider.id);
  const action = useAiSubscriptionActionMutation(provider.id);
  const [code, setCode] = useState('');
  const [isRiskAcknowledged, setRiskAcknowledged] = useState(false);
  const tab = useRef<{ window: Window; until: number } | null>(null);
  const [tabArmed, setTabArmed] = useState(0);
  const queryClient = useQueryClient();
  const brand = provider.signInBrand ?? provider.name;
  const agent = copy.agents[provider.defaultModel ?? ''] ?? provider.name;

  const data = subscription.data;
  const connecting = data?.account.connecting ?? null;
  const url = connecting?.url ?? null;

  // The panel's catalog follows the account: the backend saves or forgets the connection with it.
  const connectedNow = data?.account.connected;
  useEffect(() => {
    if (connectedNow !== undefined && connectedNow !== provider.connected) {
      void queryClient.invalidateQueries({ queryKey: ['ai', 'providers'] });
    }
  }, [connectedNow, provider.connected, queryClient]);

  // The tab opens on the click so the browser does not block it; the link arrives a moment later.
  useEffect(() => {
    const pending = tab.current;
    if (!pending || tabArmed === 0) return;
    if (pending.window.closed) {
      tab.current = null;
    } else if (url) {
      pending.window.location.href = url;
      tab.current = null;
    } else if (!connecting || data?.installing || Date.now() > pending.until) {
      pending.window.close();
      tab.current = null;
    }
  }, [url, connecting, data?.installing, tabArmed]);

  const signIn = () => {
    const opened = window.open('about:blank', '_blank');
    if (opened) {
      opened.opener = null;
      tab.current = { window: opened, until: Date.now() + TAB_WAIT_MS };
    }
    action.mutate({ action: 'login' }, { onSettled: () => setTabArmed(count => count + 1) });
  };

  const submitCode = () => {
    const clean = code.trim();
    if (!clean) return;
    action.mutate({ action: 'code', code: clean }, { onSuccess: () => setCode('') });
  };

  const disabled = isBusy || action.isPending;
  const failure = action.error
    ? aiFailureText(action.error, aiConnectionsCopy.errors.generic)
    : (data?.installError ?? data?.account.error ?? null);
  const connected = data?.account.connected ?? false;
  const capabilities = aiCapabilitiesOf(provider);

  return (
    <li
      className={`${styles.account} ${capabilityStyles.framed}`}
      data-frames={Math.min(capabilities.length, 3)}
      style={aiCapabilityFrameStyle(capabilities) as CSSProperties}
    >
      <div className={styles.accountRow}>
        <span aria-hidden className={styles.logo}>
          {brand.charAt(0)}
        </span>
        <div className={styles.accountText}>
          <span className={styles.name}>{provider.name}</span>
          <span className={styles.description}>
            {connected
              ? copy.account(data?.account.who ?? null, data?.account.plan ?? null)
              : provider.description}
          </span>
        </div>

        <div className={styles.accountSide}>
          {subscription.isLoading && <Spinner size="sm" label={aiConnectionsCopy.loading} />}

          {data && !connected && !connecting && (
            <Button variant="primary" size="sm" disabled={disabled || !isRiskAcknowledged} onClick={signIn}>
              {action.isPending ? copy.opening : copy.signIn(brand)}
            </Button>
          )}

          {connecting && (
            <Button
              variant="secondary"
              size="sm"

              disabled={action.isPending}
              onClick={() => action.mutate({ action: 'cancel' })}
            >
              {copy.cancel}
            </Button>
          )}

          {connected && (
            <>
              {provider.scriptSelection !== 'chosen' && (
                <Button variant="secondary" size="sm" disabled={disabled} onClick={onUseForScripts}>
                  {aiConnectionsCopy.useForScripts}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"

                disabled={disabled}
                onClick={() => action.mutate({ action: 'logout' })}
              >
                {copy.signOut}
              </Button>
            </>
          )}
        </div>
      </div>

      <AiCapabilityTags capabilities={capabilities} className={styles.tags} />

      {data && !connected && !connecting && (
        <AiSubscriptionRisk
          providerId={provider.id}
          isAcknowledged={isRiskAcknowledged}
          onAcknowledgedChange={setRiskAcknowledged}
        />
      )}

      {(provider.scriptSelection || provider.imageSelection) && (
        <div className={styles.roles}>
          {provider.scriptSelection === 'chosen' && (
            <Badge tone="brand">{aiConnectionsCopy.roleScripts}</Badge>
          )}
          {provider.scriptSelection === 'automatic' && (
            <Badge tone="brand" emphasis="outline">{aiConnectionsCopy.roleScriptsAutomatic}</Badge>
          )}
        </div>
      )}

      {connecting && (
        <div className={styles.signInBox}>
          <p className={styles.status}>
            <Spinner size="sm" />
            {data?.installing
              ? copy.downloading(agent, data.size)
              : url
                ? connecting.codeSent
                  ? copy.checkingCode
                  : copy.waiting
                : copy.starting}
          </p>

          {url && (
            <Button asChild size="sm" variant="accent" iconEnd={<HiOutlineArrowTopRightOnSquare aria-hidden />}>
              <a href={url} rel="noreferrer" target="_blank">
                {copy.openPage(brand)}
              </a>
            </Button>
          )}

          {connecting.userCode && (
            <p className={styles.userCode}>
              {copy.confirmCode} <strong>{connecting.userCode}</strong>
            </p>
          )}

          {url && connecting.needsCode && !connecting.codeSent && (
            <form
              className={styles.codeForm}
              onSubmit={event => {
                event.preventDefault();
                submitCode();
              }}
            >
              <div className={styles.codeRow}>
                <div className={styles.keyField}>
                <Input
                  autoComplete="off"
                  className={styles.input}
                  id={`code-${provider.id}`}
                  label={copy.pasteLabel(brand)}
                  onChange={event => setCode(event.target.value)}
                  placeholder={copy.pastePlaceholder}
                  spellCheck={false}
                  value={code}
                />
                </div>
                <Button variant="primary" size="sm" disabled={action.isPending || !code.trim()} type="submit">
                  {copy.pasteSubmit}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {connected && data?.limits && data.limits.length > 0 && (
        <ul className={styles.limits}>
          {data.limits.map(window => (
            <li key={window.name}>
              <div className={styles.limitHead}>
                <span>{copy.limit(window.name, window.used)}</span>
                <span className={styles.hint}>{resetsLabel(window.resetsAt)}</span>
              </div>
              <Progress value={window.used} label={copy.limit(window.name, window.used)} tone="accent" />
            </li>
          ))}
        </ul>
      )}

      {connected && (
        <a className={styles.docs} href={provider.docsUrl} rel="noreferrer" target="_blank">
          {copy.usage}
          <HiOutlineArrowTopRightOnSquare aria-hidden />
        </a>
      )}

      {subscription.isError && (
        <p className={styles.hint}>
          {aiFailureText(subscription.error, copy.unreachable)}{' '}
          <Button variant="link" onClick={() => void subscription.refetch()}>
            {copy.retry}
          </Button>
        </p>
      )}

      {(failure ?? message) && <p className={styles.feedback}>{failure ?? message}</p>}
    </li>
  );
}
