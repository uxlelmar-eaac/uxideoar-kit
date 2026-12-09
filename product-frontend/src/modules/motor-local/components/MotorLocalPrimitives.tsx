'use client';

import React, { useState } from 'react';
import {
  Button as UiButton,
  Checkbox as UiCheckbox,
  Input as UiInput,
  Switch as UiSwitch,
} from '@/common/ui';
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
  return (
    <UiButton
      variant={variant}
      size={size}
      loading={loading}
      disabled={disabled}
      {...rest}
    >
      {children}
    </UiButton>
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
    <UiSwitch
      checked={checked}
      disabled={disabled}
      title={disabled ? disabledReason : undefined}
      label={label}
      description={description}
      onChange={e => onChange(e.target.checked)}
    />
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
  return <UiCheckbox checked={checked} onChange={onChange} label={label} />;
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
  return <UiInput label={label} hint={hint} error={error} {...rest} />;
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
