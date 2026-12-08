'use client';

import { Badge, Button, Spinner, Switch, type BadgeTone } from '@/common/ui';
import { useState } from 'react';
import { HiOutlineArrowDownTray, HiOutlineCommandLine } from 'react-icons/hi2';
import type {
  PreparationCheck,
  PreparationInstallJob,
  PreparationStatus,
} from '../../hooks/useRootPreparation';
import {
  installVerbOf,
  preparationActionsCopy as ACTIONS,
} from '../../i18n/preparation-actions.es';
import { preparationCopy as COPY, preparationItems } from '../../i18n/preparation.es';
import styles from '../../styles/PreparationPage.module.css';
import { PreparationCommand } from './PreparationCommand';

const STATUS_TONE: Record<PreparationStatus, BadgeTone> = {
  ok: 'success',
  missing: 'danger',
  warning: 'warning',
  off: 'neutral',
};

export interface PreparationCheckRowProps {
  check: PreparationCheck;
  /** The latest install job, when it belongs to this check. */
  job: PreparationInstallJob | null;
  isInstallBusy: boolean;
  isTogglePending: boolean;
  onInstall: (checkId: string) => void;
  onToggle: (checkId: string, enabled: boolean) => void;
}

/** One requirement: status, what it is for, and its button, switch or command. */
export function PreparationCheckRow({
  check,
  job,
  isInstallBusy,
  isTogglePending,
  onInstall,
  onToggle,
}: PreparationCheckRowProps) {
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const item = preparationItems[check.id];
  const action = check.action;
  // A configured engine that does not answer (`warning`) can still be switched off.
  const canToggle = check.status === 'ok' || check.status === 'warning';
  const isSwitchedOff = Boolean(action?.switchable && check.status === 'ok' && !action.isEnabled);
  const isRunning = job?.status === 'running';
  const command = action?.manualCommand ? [action.manualCommand] : (item?.install ?? []);
  const needsWork = check.status !== 'ok';
  const statusLabel = isSwitchedOff ? ACTIONS.switchedOff : COPY.status[check.status];

  return (
    <li className={styles.check} data-status={isSwitchedOff ? 'off' : check.status}>
      <div className={styles.checkMain}>
        <Badge
          tone={isSwitchedOff ? 'neutral' : STATUS_TONE[check.status]}
          emphasis={check.status === 'missing' ? 'solid' : 'soft'}
          className={styles.checkStatus}
        >
          {statusLabel}
        </Badge>
        <div className={styles.checkText}>
          <span className={styles.checkTitleLine}>
            <strong className={styles.checkTitle}>{item?.title ?? check.id}</strong>
            {check.detail ? <code className={styles.checkDetail}>{check.detail}</code> : null}
            {check.need !== 'required' ? (
              <span className={styles.checkNeed}>{COPY.need[check.need]}</span>
            ) : null}
          </span>
          {item?.why ? <span className={styles.checkWhy}>{item.why}</span> : null}
        </div>
        <div className={styles.checkActions}>
          {isRunning ? (
            <span className={styles.running}>
              <Spinner size="sm" /> {ACTIONS.installing}
            </span>
          ) : action?.installable ? (
            <Button
              size="sm"
              variant={check.need === 'required' ? 'primary' : 'secondary'}
              iconStart={<HiOutlineArrowDownTray aria-hidden />}
              disabled={isInstallBusy}
              onClick={() => onInstall(check.id)}
            >
              {job?.status === 'failed' ? ACTIONS.retry : installVerbOf(check.id)}
            </Button>
          ) : null}
          {needsWork && command.length > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              iconStart={<HiOutlineCommandLine aria-hidden />}
              aria-expanded={isCommandOpen}
              onClick={() => setIsCommandOpen(open => !open)}
            >
              {isCommandOpen ? ACTIONS.hide : ACTIONS.how}
            </Button>
          ) : null}
          {action?.switchable ? (
            <Switch
              className={styles.checkSwitch}
              label={action.isEnabled ? ACTIONS.on : ACTIONS.off}
              title={canToggle ? ACTIONS.switchHint : undefined}
              checked={action.isEnabled}
              disabled={!canToggle || isTogglePending}
              onChange={event => onToggle(check.id, event.target.checked)}
            />
          ) : null}
        </div>
      </div>
      {job && job.status !== 'running' && job.status !== 'done' ? (
        <p className={styles.checkNote} data-tone="danger">
          {ACTIONS.jobFailed}
        </p>
      ) : null}
      {action?.blockedReason &&
      action.blockedReason !== 'manual-only' &&
      !action.installable ? (
        <p className={styles.checkNote}>{ACTIONS.blocked[action.blockedReason]}</p>
      ) : null}
      {job?.log && job.status !== 'done' ? <pre className={styles.jobLog}>{job.log}</pre> : null}
      {isCommandOpen ? (
        <div className={styles.checkInstall}>
          {check.id.startsWith('sidecar:') ? (
            <p className={styles.checkNote}>{ACTIONS.sidecarAfterStart}</p>
          ) : null}
          <PreparationCommand commands={command} />
        </div>
      ) : null}
    </li>
  );
}
