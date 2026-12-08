'use client';

import { describeApiError, isApiError } from '@/common/api/ApiError';
import { Button, Input } from '@/common/ui';
import React, { useCallback, useEffect, useState } from 'react';
import { HiCheckCircle } from 'react-icons/hi2';
import styles from '../../styles/EmailVerification.module.css';
import {
  getOwnEmailVerifiedStatus,
  postRequestEmailVerification,
  postVerifyEmail,
} from '../../api/email-verification.api';

interface EmailVerificationProps {
  email: string;
  isEmailVerified?: boolean;
}

type FeedbackTone = 'info' | 'error' | 'success';
type Feedback = { tone: FeedbackTone; text: string };

/** Longitud exacta del código que emite el backend. */
const CODE_LENGTH = 6;

/**
 * Verificación del correo de la sesión actual.
 *
 * El backend resuelve SIEMPRE el usuario desde el JWT (`GET /users/me/email-verified`),
 * así que el correo se muestra en solo lectura: antes era editable y el valor
 * escrito se ignoraba, lo que hacía creer al usuario que podía verificar otra
 * dirección desde aquí. Para cambiar el correo está "Datos de la cuenta".
 */
const EmailVerification: React.FC<EmailVerificationProps> = ({
  email,
  isEmailVerified: initialVerified,
}) => {
  const [isVerified, setIsVerified] = useState(initialVerified ?? false);
  const [checking, setChecking] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'check' | 'verify'>('check');
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const markVerified = useCallback(() => {
    setIsVerified(true);
    setFeedback({ tone: 'success', text: 'Correo verificado' });
  }, []);

  useEffect(() => {
    if (initialVerified !== undefined) setIsVerified(initialVerified);
  }, [initialVerified]);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;

    const checkEmailStatus = async () => {
      setChecking(true);
      try {
        const response = await getOwnEmailVerifiedStatus();
        if (cancelled) return;
        if (response.isEmailVerified) markVerified();
      } catch (err: unknown) {
        // Sin fallback a `GET /users/me`: es el MISMO usuario del JWT y la
        // misma sesión, así que si esto falla el otro endpoint fallaría igual.
        if (!cancelled) {
          setFeedback({
            tone: 'error',
            text: describeApiError(err, 'No se pudo comprobar el estado del correo.'),
          });
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    };

    void checkEmailStatus();
    return () => {
      cancelled = true;
    };
  }, [email, markVerified]);

  const requestCode = async () => {
    setRequesting(true);
    setFeedback(null);
    try {
      await postRequestEmailVerification(email);
      setFeedback({ tone: 'info', text: 'Código de verificación enviado al correo.' });
      setStep('verify');
    } catch (err: unknown) {
      // 429: el backend permite 3 envíos cada 15 minutos. `describeApiError`
      // añade los segundos de espera y el requestId.
      setFeedback({
        tone: 'error',
        text:
          isApiError(err) && err.isRateLimited
            ? describeApiError(
                err,
                'Has pedido demasiados códigos. Solo se permiten 3 cada 15 minutos.',
              )
            : describeApiError(err, 'Error enviando el código de verificación.'),
      });
    } finally {
      setRequesting(false);
    }
  };

  const verifyCode = async () => {
    setVerifying(true);
    setFeedback(null);
    try {
      const res = await postVerifyEmail(email, code);
      if (res?.error) {
        setFeedback({ tone: 'error', text: res.message || 'Código inválido o expirado.' });
      } else {
        markVerified();
      }
    } catch (err: unknown) {
      // 429: 10 intentos de verificación cada 15 minutos.
      setFeedback({
        tone: 'error',
        text:
          isApiError(err) && err.isRateLimited
            ? describeApiError(
                err,
                'Demasiados intentos de verificación. Solo se permiten 10 cada 15 minutos.',
              )
            : describeApiError(err, 'Error verificando el código.'),
      });
    } finally {
      setVerifying(false);
    }
  };

  if (isVerified) {
    return (
      <div className={styles.verified}>
        <span className={styles.verifiedIcon}>
          <HiCheckCircle size={20} />
        </span>
        Correo verificado
      </div>
    );
  }

  const busy = checking || requesting || verifying;

  return (
    <div className={styles.emailVerificationContainer}>
      <Input
        label="Correo"
        id="email-verification-input"
        type="email"
        value={email}
        readOnly
        autoComplete="email"
        hint="El correo se toma de tu sesión. Para cambiarlo, edítalo en «Datos de la cuenta»."
      />

      {/* Región viva: el resultado se anuncia sin mover el foco. */}
      <div aria-live="polite">
        {checking && (
          <div className={`${styles.message} ${styles.info}`}>Verificando estado del correo...</div>
        )}
        {!checking && feedback && (
          <div className={`${styles.message} ${styles[feedback.tone]}`}>{feedback.text}</div>
        )}
      </div>

      {step !== 'verify' ? (
        <Button onClick={requestCode} loading={requesting} loadingLabel="Enviando…" disabled={busy}>
          Enviar código de verificación
        </Button>
      ) : (
        <div className={styles.codeSection}>
          <Input
            label="Código de verificación"
            id="email-verification-code"
            type="text"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={CODE_LENGTH}
            autoComplete="one-time-code"
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
            disabled={verifying}
            hint={`${CODE_LENGTH} dígitos, tal y como llegan en el correo.`}
          />
          <Button
            onClick={verifyCode}
            loading={verifying}
            loadingLabel="Verificando…"
            disabled={busy || code.length !== CODE_LENGTH}
          >
            Verificar código
          </Button>
        </div>
      )}
    </div>
  );
};

export default EmailVerification;
