'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageHeader, Skeleton } from '@/common/ui';
import type { AiProvider } from '../api/ai-connections.api';
import AiBuiltInEngines from './AiBuiltInEngines';
import AiCapabilityLegend from './AiCapabilityLegend';
import { localServerInput, type AiLocalServerDraft } from './AiLocalServerFields';
import AiProviderCard from './AiProviderCard';
import AiRolesGuide from './AiRolesGuide';
import AiSubscriptionCard from './AiSubscriptionCard';
import {
  useAiProvidersQuery,
  useAssignAiScriptSlotMutation,
  useConnectAiProviderMutation,
  useDisconnectAiProviderMutation,
  useStartAiOAuthMutation,
  useVerifyAiProviderMutation,
} from '../hooks/useAiConnections';
import {
  aiConnectionsCopy,
  aiFailureText,
  aiProviderDescription,
  aiProviderLabel,
  aiServerText,
} from '../i18n/aiConnections.es';
import {
  AI_BUILT_IN_ENGINES,
  AI_CAPABILITY_GROUP_ORDER,
  AI_CAPABILITY_ORDER,
  aiCapabilitiesOf,
  aiCapabilityGroupOf,
  type AiCapability,
} from '../lib/aiCapabilities';
import styles from '../styles/AiConnections.module.css';

export default function AiConnectionsPanel() {
  const providers = useAiProvidersQuery();
  const connect = useConnectAiProviderMutation();
  const verify = useVerifyAiProviderMutation();
  const disconnect = useDisconnectAiProviderMutation();
  const assignSlot = useAssignAiScriptSlotMutation();
  const startOAuth = useStartAiOAuthMutation();
  const queryClient = useQueryClient();

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [localServers, setLocalServers] = useState<Record<string, AiLocalServerDraft>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);
  const [activeCapability, setActiveCapability] = useState<AiCapability | null>(null);

  const catalog = providers.data ?? [];
  const isModuleOff = providers.error?.message.includes('Module') ?? false;
  const isBusy =
    connect.isPending || verify.isPending || disconnect.isPending || assignSlot.isPending || startOAuth.isPending;
  const scriptProvider = catalog.find((provider) => provider.scriptSelection);
  const imageProvider = catalog.find((provider) => provider.imageSelection);
  const providerCountByCapability = Object.fromEntries(
    AI_CAPABILITY_ORDER.map((capability) => [
      capability,
      catalog.filter((provider) => aiCapabilitiesOf(provider).includes(capability)).length +
        AI_BUILT_IN_ENGINES.filter((engine) => engine.capabilities.includes(capability)).length,
    ]),
  ) as Record<AiCapability, number>;
  const visibleCatalog = activeCapability
    ? catalog.filter((provider) => aiCapabilitiesOf(provider).includes(activeCapability))
    : catalog;

  const note = (providerId: string, text: string) => {
    setMessages((previous) => ({ ...previous, [providerId]: text }));
  };

  // Google sends the browser back with ?oauth=<provider>|error&reason=<code>; the URL is cleaned at once.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get('oauth');
    if (!outcome) return;
    if (outcome === 'error') {
      setOauthNotice(aiServerText(params.get('reason') ?? 'oauth_cancelled'));
    } else {
      setMessages((previous) => ({ ...previous, [outcome]: aiConnectionsCopy.oauthConnected }));
      void queryClient.invalidateQueries({ queryKey: ['ai'] });
    }
    params.delete('oauth');
    params.delete('reason');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, [queryClient]);

  const handleSignIn = async (provider: AiProvider) => {
    try {
      const { authorizeUrl } = await startOAuth.mutateAsync(provider.id);
      window.location.assign(authorizeUrl);
    } catch (error) {
      note(provider.id, aiFailureText(error, aiConnectionsCopy.saveFailed));
    }
  };

  const handleSaveProject = async (provider: AiProvider, projectId: string, location: string) => {
    try {
      await connect.mutateAsync({ providerId: provider.id, input: { projectId, location } });
      note(provider.id, aiConnectionsCopy.projectSaved);
      const result = await verify.mutateAsync(provider.id);
      note(provider.id, aiServerText(result.message));
    } catch (error) {
      note(provider.id, aiFailureText(error, aiConnectionsCopy.saveFailed));
    }
  };

  const handleConnect = async (provider: AiProvider) => {
    const draft = (drafts[provider.id] ?? '').trim();
    if (provider.authKind === 'api_key' && draft.length === 0) {
      note(provider.id, aiConnectionsCopy.keyRequired);
      return;
    }
    try {
      await connect.mutateAsync({
        providerId: provider.id,
        input:
          provider.authKind === 'local'
            ? localServerInput(localServers[provider.id] ?? { baseUrl: '', model: '' })
            : { apiKey: draft.length > 0 ? draft : undefined },
      });
      setDrafts((previous) => ({ ...previous, [provider.id]: '' }));
    } catch (error) {
      note(provider.id, aiFailureText(error, aiConnectionsCopy.saveFailed));
      return;
    }
    // Proved at once, as the setup steps promise: a wrong key must not count as ready.
    try {
      const result = await verify.mutateAsync(provider.id);
      note(provider.id, aiServerText(result.message));
    } catch {
      note(provider.id, aiConnectionsCopy.savedHint);
    }
  };

  const handleVerify = async (provider: AiProvider) => {
    try {
      const result = await verify.mutateAsync(provider.id);
      note(provider.id, aiServerText(result.message));
    } catch (error) {
      note(provider.id, aiFailureText(error, aiConnectionsCopy.verifyFailed));
    }
  };

  const handleDisconnect = async (provider: AiProvider) => {
    try {
      await disconnect.mutateAsync(provider.id);
      note(provider.id, aiConnectionsCopy.forgot);
    } catch (error) {
      note(provider.id, aiFailureText(error, aiConnectionsCopy.disconnectFailed));
    }
  };

  const handleUseForScripts = async (provider: AiProvider) => {
    try {
      await assignSlot.mutateAsync(provider.id);
      note(provider.id, aiConnectionsCopy.scriptChosen(aiProviderLabel(provider)));
    } catch (error) {
      note(provider.id, aiFailureText(error, aiConnectionsCopy.slotFailed));
    }
  };

  return (
    <section className={styles.container}>
      <PageHeader
        eyebrow={aiConnectionsCopy.eyebrow}
        title={aiConnectionsCopy.title}
        subtitle={aiConnectionsCopy.subtitle}
      />

      {catalog.length > 0 && (
        <AiRolesGuide
          imageProviderName={imageProvider ? aiProviderLabel(imageProvider) : null}
          isScriptProviderAutomatic={scriptProvider?.scriptSelection === 'automatic'}
          scriptProviderName={scriptProvider ? aiProviderLabel(scriptProvider) : null}
        />
      )}

      {catalog.length > 0 && (
        <AiCapabilityLegend
          activeCapability={activeCapability}
          onActiveCapabilityChange={setActiveCapability}
          providerCountByCapability={providerCountByCapability}
        />
      )}

      {isModuleOff && <p className={styles.alert}>{aiConnectionsCopy.moduleOff}</p>}

      {providers.isError && !isModuleOff && (
        <p className={styles.alert}>{aiConnectionsCopy.catalogError(providers.error.message)}</p>
      )}

      {oauthNotice && <p className={styles.alert}>{oauthNotice}</p>}

      {providers.isLoading && (
        <div className={styles.cardGrid} aria-busy="true" aria-label={aiConnectionsCopy.loading}>
          <Skeleton variant="block" height="10rem" />
          <Skeleton variant="block" height="10rem" />
        </div>
      )}

      {AI_CAPABILITY_GROUP_ORDER.map((groupId) => {
        const members = visibleCatalog.filter((provider) => aiCapabilityGroupOf(provider) === groupId);
        if (members.length === 0) return null;
        const group = aiConnectionsCopy.capabilityGroups[groupId];
        const keyed = members.filter((provider) => provider.authKind !== 'subscription');
        const subscriptions = members.filter((provider) => provider.authKind === 'subscription');
        return (
          <section aria-labelledby={`ai-group-${groupId}`} className={styles.group} key={groupId}>
            <div className={styles.groupHead}>
              <h2 className={styles.groupTitle} id={`ai-group-${groupId}`}>
                {group.title}
              </h2>
              <p className={styles.hint}>{group.hint}</p>
            </div>
            {keyed.length > 0 && <ul className={styles.cardGrid}>{keyed.map(renderCard)}</ul>}
            {subscriptions.length > 0 && (
              <>
                <div className={styles.subgroupHead}>
                  <h3 className={styles.subgroupTitle}>{aiConnectionsCopy.subscriptions.title}</h3>
                  <p className={styles.hint}>{aiConnectionsCopy.subscriptions.hint}</p>
                </div>
                <ul className={styles.cardGrid}>
                  {subscriptions.map((provider) => (
                    <AiSubscriptionCard
                      isBusy={isBusy}
                      key={provider.id}
                      message={messages[provider.id]}
                      onUseForScripts={() => handleUseForScripts(provider)}
                      provider={provider}
                    />
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })}

      {catalog.length > 0 && <AiBuiltInEngines activeCapability={activeCapability} />}
    </section>
  );

  function renderCard(provider: AiProvider) {
    return (
      <AiProviderCard
        description={aiProviderDescription(provider)}
        draft={drafts[provider.id] ?? ''}
        connectPending={connect.isPending}
        isBusy={isBusy}
        key={provider.id}
        label={aiProviderLabel(provider)}
        message={messages[provider.id]}
        onConnect={() => handleConnect(provider)}
        onDisconnect={() => handleDisconnect(provider)}
        onDraft={(value) => setDrafts((previous) => ({ ...previous, [provider.id]: value }))}
        localServer={localServers[provider.id]}
        onLocalServer={(next) => setLocalServers((previous) => ({ ...previous, [provider.id]: next }))}
        onSaveProject={(projectId, location) => handleSaveProject(provider, projectId, location)}
        onSignIn={() => handleSignIn(provider)}
        onUseForScripts={() => handleUseForScripts(provider)}
        signInPending={startOAuth.isPending && startOAuth.variables === provider.id}
        onVerify={() => handleVerify(provider)}
        provider={provider}
        verifyPending={verify.isPending}
      />
    );
  }
}
