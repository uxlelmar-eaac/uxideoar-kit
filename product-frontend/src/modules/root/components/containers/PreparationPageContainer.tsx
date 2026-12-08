'use client';

import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, type BadgeTone } from '@/common/ui';
import { HiOutlineArrowPath } from 'react-icons/hi2';
import {
  PREPARATION_GROUP_ORDER,
  usePreparationActions,
  useRootPreparation,
  type PreparationStatus,
} from '../../hooks/useRootPreparation';
import { preparationActionsCopy as ACTIONS } from '../../i18n/preparation-actions.es';
import { preparationCopy as COPY, preparationSteps } from '../../i18n/preparation.es';
import styles from '../../styles/PreparationPage.module.css';
import { PreparationCheckRow } from '../ui/PreparationCheckRow';
import { PreparationCommand } from '../ui/PreparationCommand';

const SUMMARY_TONE: Record<PreparationStatus, BadgeTone> = {
  ok: 'success',
  missing: 'danger',
  warning: 'warning',
  off: 'neutral',
};
const SUMMARY_ORDER: readonly PreparationStatus[] = ['ok', 'missing', 'warning', 'off'];

function ManualGuide() {
  return (
    <details className={styles.guide}>
      <summary className={styles.guideSummary}>{COPY.quickStartTitle}</summary>
      <p className={styles.sectionIntro}>{COPY.quickStartIntro}</p>
      <ol className={styles.steps}>
        {preparationSteps.map(step => (
          <li key={step.title}>
            <Card title={step.title} description={step.description} className={styles.stepCard}>
              <PreparationCommand commands={step.commands} />
            </Card>
          </li>
        ))}
      </ol>
    </details>
  );
}

export function PreparationPageContainer() {
  const { report, loading, refreshing, error, refetch } = useRootPreparation();
  const actions = usePreparationActions();
  const requiredMissing =
    report?.checks.filter(check => check.status === 'missing' && check.need === 'required')
      .length ?? 0;
  const actionError = actions.installError ?? actions.toggleError;

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow={COPY.eyebrow}
        title={COPY.title}
        subtitle={COPY.subtitle}
        actions={
          <Button
            size="sm"
            variant="secondary"
            iconStart={<HiOutlineArrowPath aria-hidden />}
            onClick={refetch}
            loading={refreshing}
          >
            {COPY.refresh}
          </Button>
        }
      />
      {loading && !report ? (
        <section aria-busy="true" aria-label={COPY.loading}>
          <Skeleton variant="block" height="12rem" />
        </section>
      ) : error || !report ? (
        <EmptyState
          title={COPY.errorTitle}
          description={COPY.errorDescription}
          action={
            <Button variant="secondary" onClick={refetch}>
              {COPY.retry}
            </Button>
          }
        />
      ) : (
        <>
          <div className={styles.summary} aria-label={COPY.checklistTitle}>
            <strong
              className={styles.verdict}
              data-tone={requiredMissing > 0 ? 'danger' : 'success'}
            >
              {requiredMissing > 0 ? COPY.someMissing(requiredMissing) : COPY.allReady}
            </strong>
            {SUMMARY_ORDER.filter(status => report.summary[status] > 0).map(status => (
              <Badge key={status} tone={SUMMARY_TONE[status]}>
                {report.summary[status]} {COPY.summary[status]}
              </Badge>
            ))}
            <span className={styles.meta}>
              {report.platform ? `${report.platform.label} · ` : ''}
              <code>{report.environment}</code> ·{' '}
              {new Date(report.checkedAt).toLocaleTimeString('es-MX')}
            </span>
          </div>
          {report.platform && !report.platform.canElevate && report.platform.os !== 'darwin' ? (
            <p className={styles.hint}>{ACTIONS.noElevation}</p>
          ) : null}
          {actionError ? (
            <p className={styles.hint} data-tone="danger" role="alert">
              {actionError}
            </p>
          ) : null}

          <div className={styles.groups}>
            {PREPARATION_GROUP_ORDER.map(group => {
              const checks = report.checks.filter(check => check.group === group);
              if (checks.length === 0) return null;
              const groupMissing = checks.filter(check => check.status !== 'ok').length;
              return (
                <section key={group} className={styles.group} aria-label={COPY.groups[group]}>
                  <h2 className={styles.groupTitle}>
                    {COPY.groups[group]}
                    <span className={styles.groupCount}>
                      {checks.length - groupMissing}/{checks.length}
                    </span>
                  </h2>
                  <ul className={styles.checkList}>
                    {checks.map(check => (
                      <PreparationCheckRow
                        key={check.id}
                        check={check}
                        job={actions.job?.checkId === check.id ? actions.job : null}
                        isInstallBusy={actions.isInstalling}
                        isTogglePending={actions.pendingToggleId === check.id}
                        onInstall={actions.install}
                        onToggle={actions.setEnabled}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
      <ManualGuide />
    </div>
  );
}
