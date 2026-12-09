'use client';

import React, { useState } from 'react';
import type { CheckStatus } from '../api/kitTypes';
import type { StatusTone } from '../data/profileCatalog';
import styles from '../styles/MotorLocal.module.css';

export const statusTone = (status: CheckStatus): StatusTone => status;

export function Card({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>{title}</h2>
        {actions ? <div className={styles.cardActions}>{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
}) {
  const variantClass =
    variant === 'primary'
      ? styles.btnPrimary
      : variant === 'secondary'
        ? styles.btnSecondary
        : variant === 'danger'
          ? styles.btnDanger
          : styles.btnGhost;
  return (
    <button
      type='button'
      className={`${styles.btn} ${variantClass} ${size === 'sm' ? styles.btnSm : ''}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? 'Procesando…' : children}
    </button>
  );
}

export function StatusBadge({
  tone,
  label,
}: {
  tone: StatusTone;
  label?: string;
}) {
  const defaultLabels: Record<StatusTone, string> = {
    ok: 'OK',
    warning: 'Aviso',
    error: 'Error',
    off: 'Apagado',
  };
  const toneClass =
    tone === 'ok'
      ? styles.badgeOk
      : tone === 'warning'
        ? styles.badgeWarning
        : tone === 'error'
          ? styles.badgeError
          : styles.badgeOff;
  return (
    <span className={`${styles.badge} ${toneClass}`}>
      {label ?? defaultLabels[tone]}
    </span>
  );
}

export function Banner({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
}) {
  const toneClass =
    tone === 'success'
      ? styles.bannerSuccess
      : tone === 'warning'
        ? styles.bannerWarning
        : tone === 'error'
          ? styles.bannerError
          : styles.bannerInfo;
  return (
    <div className={`${styles.banner} ${toneClass}`} role='status'>
      {title ? <div className={styles.bannerTitle}>{title}</div> : null}
      <div>{children}</div>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
  disabledReason,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  disabledReason?: string;
}) {
  return (
    <label className={styles.switchRow} title={disabled ? disabledReason : undefined}>
      <span className={styles.switchText}>
        <span className={styles.switchLabel}>{label}</span>
        {description ? <span className={styles.switchDesc}>{description}</span> : null}
      </span>
      <input
        type='checkbox'
        className={styles.switchInput}
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
      />
    </label>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  label: string;
}) {
  return (
    <label className={styles.row} style={{ cursor: 'pointer' }}>
      <input
        type='checkbox'
        className={styles.switchInput}
        checked={checked}
        onChange={onChange}
      />
      <span>{label}</span>
    </label>
  );
}

export function Input({
  label,
  hint,
  error,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  return (
    <label className={styles.inputGroup}>
      <span className={styles.inputLabel}>{label}</span>
      <input
        className={`${styles.input} ${error ? styles.inputError : ''}`}
        {...rest}
      />
      {error ? (
        <span className={styles.errorText}>{error}</span>
      ) : hint ? (
        <span className={styles.hint}>{hint}</span>
      ) : null}
    </label>
  );
}

export function Spinner({ label }: { label: string }) {
  return <p className={styles.spinner}>{label}</p>;
}

export function Modal({
  open,
  onClose,
  title,
  confirmLabel,
  cancelLabel = 'Cancelar',
  confirmPhrase,
  loading,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmPhrase?: string;
  loading?: boolean;
  onConfirm: () => void;
  children: React.ReactNode;
}) {
  const [typed, setTyped] = useState('');
  if (!open) return null;
  const blocked = Boolean(confirmPhrase && typed.trim() !== confirmPhrase);

  return (
    <div className={styles.modalOverlay} role='dialog' aria-modal='true'>
      <div className={styles.modalCard}>
        <h3 className={styles.cardTitle}>{title}</h3>
        {children}
        {confirmPhrase ? (
          <Input
            label={`Escribe «${confirmPhrase}» para confirmar`}
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder={confirmPhrase}
          />
        ) : null}
        <div className={styles.modalFooter}>
          <Button variant='secondary' onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={confirmPhrase ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
            disabled={blocked}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
