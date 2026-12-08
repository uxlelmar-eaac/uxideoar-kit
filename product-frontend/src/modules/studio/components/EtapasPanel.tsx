'use client';

import type {
  StageProgress,
  StagesProgress,
  StageStatus,
  StylePhase,
} from '../api/styles.api';
import { Progress, Stepper, type StepState } from '@/common/ui';
import { renderStageLabel } from '../lib/renderStageLabel';
import styles from '../styles/StudioStages.module.css';

const PHASE_LABEL: Record<StylePhase, string> = {
  idea: 'Idea',
  script: 'Guion',
  sound: 'Sonido',
  video: 'Video',
  delivery: 'Entrega',
};

const PHASES: StylePhase[] = ['idea', 'script', 'sound', 'video', 'delivery'];

const STATUS_LABEL: Record<StageStatus, string> = {
  done: 'hecha',
  running: 'en curso',
  waiting: 'espera',
  pending: 'pendiente',
  skipped: 'saltada',
};

const JOB_STAGE_LABEL: Record<string, string> = {
  queued: 'En cola',
  voice: 'Generando la voz',
  frames: 'Pintando las escenas',
  muxing: 'Armando el archivo',
  done: 'Terminado',
};

function phaseState(items: StageProgress[], progress: StagesProgress): StepState {
  if (items.every((stage) => stage.done)) return 'done';
  const currentHere =
    progress.current >= 0 && progress.stages[progress.current]?.phase === items[0]?.phase;
  return currentHere ? 'current' : 'upcoming';
}

function phaseJob(items: StageProgress[]): StageProgress['job'] {
  return items.find((stage) => stage.job)?.job ?? null;
}

/** Progress checklist for a studio project (Sloth-style stages UI). */
export default function EtapasPanel({
  progress,
}: {
  progress: StagesProgress | null;
}) {
  if (
    !progress ||
    !Array.isArray(progress.stages) ||
    progress.stages.length === 0
  ) {
    return null;
  }

  const steps = PHASES.flatMap((phase) => {
    const items = progress.stages.filter((stage) => stage.phase === phase);
    if (items.length === 0) return [];
    const job = phaseJob(items);
    const live =
      items.find((stage) => stage.status === 'running') ??
      items.find((stage) => stage.status === 'waiting') ??
      items[0];
    const jobRunning = job && (job.status === 'QUEUED' || job.status === 'RUNNING');
    return [
      {
        id: phase,
        label: PHASE_LABEL[phase],
        state: phaseState(items, progress),
        description: (
          <>
            {live && <span className={styles.etapaPhaseStatus}>{STATUS_LABEL[live.status]}</span>}
            <ul className={styles.etapaSteps}>
              {items.map((stage) => (
                <li key={stage.readyKey}>
                  <span aria-hidden>
                    {stage.done ? '✓' : stage.status === 'skipped' ? '–' : '○'}
                  </span>{' '}
                  {stage.name}
                  <span className={styles.etapaStepStatus}>
                    {' · '}
                    {STATUS_LABEL[stage.status]}
                  </span>
                </li>
              ))}
            </ul>
            {jobRunning && (
              <span className={styles.etapaJobProgress}>
                <Progress label={renderStageLabel(job.stage, JOB_STAGE_LABEL)} value={job.progress} />
                <span className={styles.progressLabel}>
                  {renderStageLabel(job.stage, JOB_STAGE_LABEL)}
                  {' · '}
                  {job.progress}%
                </span>
              </span>
            )}
          </>
        ),
      },
    ];
  });

  return (
    <section aria-label="Etapas del video" className={styles.etapasPanel}>
      <p className={styles.stripTitle}>{'Etapas'}</p>
      <Stepper className={styles.etapasList} label="Fases del video" steps={steps} />
      {progress.activeWait && (
        <p className={styles.hint} role="status">
          {progress.activeWait}
        </p>
      )}
      {progress.finished && (
        <p className={styles.hint} role="status">
          {'Entrega lista.'}
        </p>
      )}
    </section>
  );
}
