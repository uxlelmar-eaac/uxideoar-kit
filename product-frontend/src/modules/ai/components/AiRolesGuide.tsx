'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { HiCheckCircle, HiExclamationTriangle } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import { aiConnectionsCopy } from '../i18n/aiConnections.es';
import styles from '../styles/AiConnections.module.css';

const RETURN_STORAGE_KEY = 'ai.connections.return';

/** Only paths inside the app: the value comes from the URL and must not open a redirect. */
const isSafeReturn = (value: string | null): value is string =>
  !!value && value.startsWith('/app/') && !value.startsWith('//');

interface AiRolesGuideProps {
  /** Connection that writes scripts, or null when none can. */
  scriptProviderName?: string | null;
  isScriptProviderAutomatic?: boolean;
  /** Connection that paints scene images, or null when none can. */
  imageProviderName?: string | null;
}

/**
 * One line per role: who writes and who paints, and a way back to the studio.
 * The return path survives the Google sign-in round trip through sessionStorage.
 */
export default function AiRolesGuide({
  scriptProviderName = null,
  isScriptProviderAutomatic = false,
  imageProviderName = null,
}: AiRolesGuideProps) {
  const [returnTo, setReturnTo] = useState<string | null>(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('return');
    if (isSafeReturn(fromUrl)) {
      window.sessionStorage.setItem(RETURN_STORAGE_KEY, fromUrl);
      setReturnTo(fromUrl);
      return;
    }
    const stored = window.sessionStorage.getItem(RETURN_STORAGE_KEY);
    if (isSafeReturn(stored)) setReturnTo(stored);
  }, []);

  const roles = aiConnectionsCopy.roles;
  const isReady = scriptProviderName !== null && imageProviderName !== null;
  return (
    <section className={styles.guide} aria-label={roles.title}>
      <ul className={styles.summary}>
        <RoleStatus
          label={roles.scripts}
          value={
            scriptProviderName === null
              ? null
              : isScriptProviderAutomatic
                ? `${scriptProviderName} · ${roles.automatic}`
                : scriptProviderName
          }
          missing={roles.scriptsMissing}
        />
        <RoleStatus label={roles.images} value={imageProviderName} missing={roles.imagesMissing} />
        {returnTo && (
          <li className={styles.summaryAction}>
            <Button asChild variant="secondary" size="sm">
              <Link href={returnTo} onClick={() => window.sessionStorage.removeItem(RETURN_STORAGE_KEY)}>
                {roles.backToStudio}
              </Link>
            </Button>
          </li>
        )}
      </ul>
      {!isReady && <p className={styles.hint}>{roles.minimum}</p>}
    </section>
  );
}

function RoleStatus({ label, value, missing }: { label: string; value: string | null; missing: string }) {
  return (
    <li className={styles.summaryItem} data-ready={value !== null}>
      {value !== null ? (
        <HiCheckCircle aria-hidden className={styles.summaryIcon} />
      ) : (
        <HiExclamationTriangle aria-hidden className={styles.summaryIcon} />
      )}
      <span className={styles.summaryRole}>{label}</span>
      <span>{value ?? missing}</span>
    </li>
  );
}
