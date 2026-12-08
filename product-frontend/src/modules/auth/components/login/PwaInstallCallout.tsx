'use client';

import { Button } from '@/common/ui';
import React, { useCallback, useEffect, useState } from 'react';
import { HiArrowDownTray } from 'react-icons/hi2';
import styles from '@/modules/auth/styles/pwa-install-callout.module.css';
import { siteConfig } from '@/site.config';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isLikelyIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isLikelyAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

function InstallHelpText() {
  if (isLikelyIOS()) {
    return (
      <ol className={styles.instructionsList}>
        <li>
          Toca el botón <strong>Compartir</strong> (cuadrado con flecha hacia arriba).
        </li>
        <li>
          Elige <strong>Añadir a inicio</strong> o <strong>Añadir a pantalla de inicio</strong>.
        </li>
        <li>
          Confirma con <strong>Añadir</strong>.
        </li>
      </ol>
    );
  }
  if (isLikelyAndroid()) {
    return (
      <ol className={styles.instructionsList}>
        <li>
          Abre el menú del navegador (<strong>⋮</strong> en Chrome).
        </li>
        <li>
          Toca <strong>Instalar aplicación</strong> o{' '}
          <strong>Añadir a la pantalla principal</strong>.
        </li>
        <li>Confirma la instalación.</li>
      </ol>
    );
  }
  return (
    <ol className={styles.instructionsList}>
      <li>
        En <strong>Chrome</strong> o <strong>Edge</strong>: mira el icono de instalación junto a la
        barra de direcciones, o menú <strong>⋮</strong> → <strong>Instalar aplicación</strong> /{' '}
        <strong>Instalar {siteConfig.name}</strong>.
      </li>
      <li>Si no aparece, prueba en ventana normal (no incógnito) y con HTTPS.</li>
      <li>En otro navegador, usa la opción equivalente para “instalar” o “acceso directo”.</li>
    </ol>
  );
}

const PwaInstallCallout: React.FC = () => {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setShowHelp(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  }, []);

  const handleInstallClick = useCallback(async () => {
    if (busy) return;
    if (deferred) {
      setBusy(true);
      try {
        await deferred.prompt();
        await deferred.userChoice;
        setDeferred(null);
      } catch (e) {
        console.warn('[PwaInstallCallout] prompt', e);
        setShowHelp(true);
      } finally {
        setBusy(false);
      }
      return;
    }
    setShowHelp(v => !v);
  }, [busy, deferred]);

  if (isStandalone()) return null;

  const canUseNativePrompt = Boolean(deferred);

  return (
    <div className={styles.wrap}>
      <Button
        variant="secondary"

        onClick={handleInstallClick}
        disabled={busy}
        aria-expanded={showHelp}
        aria-controls="pwa-install-help"
      >
        <HiArrowDownTray className={styles.installIcon} aria-hidden />
        {busy ? 'Abriendo…' : 'Instalar aplicación'}
      </Button>
      <p className={styles.hint}>
        {canUseNativePrompt
          ? 'Se abrirá el instalador del navegador. También puedes ver pasos manuales abajo.'
          : 'Tu navegador no ofrece instalación automática aquí; usa los pasos que aparecen al pulsar el botón.'}
      </p>
      {canUseNativePrompt && (
        <Button
          variant="link"

          onClick={() => setShowHelp(v => !v)}
          aria-expanded={showHelp}
          aria-controls="pwa-install-help"
        >
          {showHelp ? 'Ocultar pasos manuales' : 'Ver pasos manuales'}
        </Button>
      )}
      {showHelp && (
        <div
          id="pwa-install-help"
          className={styles.instructions}
          role="region"
          aria-label="Instalación manual"
        >
          <p className={styles.instructionsTitle}>Instalar sin diálogo automático</p>
          <InstallHelpText />
        </div>
      )}
    </div>
  );
};

export default PwaInstallCallout;
