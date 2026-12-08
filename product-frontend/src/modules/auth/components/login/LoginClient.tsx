'use client';

import { ApiError } from '@/common/api/ApiError';
import { getCurrentUser } from '@/common/api/current-user.api';
import { getPostLoginRedirectPath } from '@/common/core/access';
import { siteConfig } from '@/site.config';
import { Button, Checkbox, IconButton, Input, Logo } from '@/common/ui';
import { useNotification } from '@/common/notifications/useNotification';
import { messageFromLoginError, postLogin } from '@/modules/auth/api/login.api';
import { consumeSkipSessionRestore, logoutQuietly } from '@/modules/auth/api/session.api';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { HiEye, HiEyeSlash } from 'react-icons/hi2';
import styles from '@/modules/auth/styles/login-client.module.css';
import PwaInstallCallout from './PwaInstallCallout';

// El texto del error lo construye `messageFromLoginError` de `login.api`: la
// copia local que vivía aquí hurgaba en `err.response.message` (una forma que
// el cliente HTTP ya no produce), no trataba el 429 y perdía el `requestId`.

const LoginClient: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  /** Mientras se confirma si ya hay sesión recuperable vía API. */
  const [checkingSession, setCheckingSession] = useState(true);
  const { notify } = useNotification();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    // No usar un ref “ya comprobé”: en React Strict Mode el effect se monta,
    // limpia y vuelve a montar en la MISMA instancia; el ref quedaría en true
    // y el segundo pase saldría sin relanzar la comprobación ni quitar el
    // spinner → pantalla eterna de “Comprobando sesión…”.
    const safetyId = window.setTimeout(() => {
      if (!cancelled) setCheckingSession(false);
    }, 10_000);

    (async () => {
      try {
        // Logout explícito: no restaurar aunque el access JWT siga vivo un rato.
        if (consumeSkipSessionRestore()) {
          await logoutQuietly({ markSkip: false });
          if (!cancelled) setCheckingSession(false);
          return;
        }

        try {
          // Confirmar sesión con la API (renueva solo ante 401). Nunca redirigir
          // solo por cookie: eso pelea con PanelGuard y crea /login ↔ panel.
          const user = await getCurrentUser();
          if (cancelled) return;
          router.replace(getPostLoginRedirectPath(user.role));
          router.refresh();
          // Si la navegación no desmonta a tiempo, el safety timeout libera el
          // formulario; no apagamos el spinner aquí para evitar un flash del
          // login cuando la sesión sí es válida.
        } catch (err) {
          // Access huérfano (cookie presente, refresh muerto): limpiar para que
          // el middleware no deje entrar al shell con sesión irrecuperable.
          if (err instanceof ApiError && err.isUnauthorized) {
            await logoutQuietly({ markSkip: false });
          }
          if (!cancelled) setCheckingSession(false);
        }
      } catch {
        if (!cancelled) setCheckingSession(false);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(safetyId);
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { user } = await postLogin({
        email: email.trim(),
        password,
        rememberMe,
      });
      notify('¡Inicio de sesión exitoso!', 'success');
      router.replace(getPostLoginRedirectPath(user.role));
      router.refresh();
    } catch (err) {
      notify(messageFromLoginError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className={styles.container}>
        <div className={styles.logotype}>
          <Logo className={styles.logotypeImage} title={siteConfig.name} />
        </div>
        <p className={styles.title}>Comprobando sesión…</p>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.logotype}>
        <Logo className={styles.logotypeImage} title={siteConfig.name} />
      </div>
      <h2 className={styles.title}>Iniciar sesión</h2>
      <form onSubmit={handleSubmit} className={styles.form}>
        <Input
          id="login-email"
          label="Correo electrónico"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          placeholder="correo@ejemplo.com"
        />
        <Input
          id="login-password"
          label="Contraseña"
          type={showPassword ? 'text' : 'password'}
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          placeholder="Contraseña"
          trailing={
            <IconButton
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              icon={showPassword ? <HiEyeSlash /> : <HiEye />}
              onClick={() => setShowPassword(v => !v)}
              size="sm"
            />
          }
        />
        <Checkbox
          id="login-remember-me"
          checked={rememberMe}
          onChange={e => setRememberMe(e.target.checked)}
          label="Mantener sesión iniciada"
        />
        <Button
          variant="primary"
          type="submit"
          fullWidth
          loading={loading}
          loadingLabel="Ingresando..."
        >
          Ingresar
        </Button>
      </form>
      <PwaInstallCallout />
    </div>
  );
};

export default LoginClient;
