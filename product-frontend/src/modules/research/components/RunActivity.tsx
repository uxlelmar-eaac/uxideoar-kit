'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  HiCheckCircle,
  HiChevronDown,
  HiChevronUp,
  HiOutlineInformationCircle,
  HiXCircle,
} from 'react-icons/hi2';
import { Button, Spinner } from '@/common/ui';
import type { ProgressStep } from '../api/research.api';
import styles from '../styles/RunActivity.module.css';

const DEFAULT_COPY = {
  live: 'Lo que está haciendo el agente',
  starting: 'Arrancando la investigación…',
  last: (count: number) => `Registro de la última corrida (${count} pasos)`,
  show: 'Ver',
  hide: 'Ocultar',
};

export type RunActivityCopy = typeof DEFAULT_COPY;

const TICK_MS = 1_000;

/** "3 s", "1 min 05 s". */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`;
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function StepIcon({ state }: { state: ProgressStep['state'] }) {
  if (state === 'running') return <Spinner size="sm" />;
  if (state === 'done') return <HiCheckCircle className={styles.done} aria-hidden="true" />;
  if (state === 'failed') return <HiXCircle className={styles.failed} aria-hidden="true" />;
  return <HiOutlineInformationCircle className={styles.info} aria-hidden="true" />;
}

function StepRow({ step, now }: { step: ProgressStep; now: number }) {
  const started = Date.parse(step.startedAt);
  const ended = step.endedAt ? Date.parse(step.endedAt) : now;
  const showTime = step.state !== 'info';
  return (
    <li className={styles.step} data-state={step.state}>
      <span className={styles.icon}>
        <StepIcon state={step.state} />
      </span>
      <div className={styles.body}>
        <p className={styles.label}>{step.label}</p>
        {step.detail && <p className={styles.detail}>{step.detail}</p>}
      </div>
      {showTime && <span className={styles.time}>{formatElapsed(ended - started)}</span>}
    </li>
  );
}

/**
 * Live log of a run (a research, a script draft): every search, page read and
 * model call as the backend reports it. After the run it folds into "last run"
 * so a failure can still be traced.
 */
export function RunActivity({
  steps,
  running,
  copy,
  flush = false,
}: {
  steps: ProgressStep[];
  running: boolean;
  copy?: Partial<RunActivityCopy>;
  /** Without the outer margin, for panes that already space their content. */
  flush?: boolean;
}) {
  const COPY = { ...DEFAULT_COPY, ...copy };
  const [open, setOpen] = useState(false);
  const now = useNow(running);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (running && list) list.scrollTop = list.scrollHeight;
  }, [running, steps.length]);

  if (!running && steps.length === 0) return null;
  const firstStart = steps[0] ? Date.parse(steps[0].startedAt) : now;

  if (!running) {
    return (
      <section className={styles.root} data-flush={flush} aria-label={COPY.last(steps.length)}>
        <div className={styles.header}>
          <span className={styles.title}>{COPY.last(steps.length)}</span>
          <Button
            size="sm"
            variant="ghost"
            iconEnd={open ? <HiChevronUp /> : <HiChevronDown />}
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
          >
            {open ? COPY.hide : COPY.show}
          </Button>
        </div>
        {open && (
          <ol className={styles.list}>
            {steps.map((step) => (
              <StepRow key={step.id} step={step} now={now} />
            ))}
          </ol>
        )}
      </section>
    );
  }

  return (
    <section className={styles.root} data-live="true" data-flush={flush} aria-label={COPY.live}>
      <div className={styles.header}>
        <span className={styles.title}>
          <Spinner size="sm" /> {COPY.live}
        </span>
        <span className={styles.time}>{formatElapsed(now - firstStart)}</span>
      </div>
      <ol ref={listRef} className={styles.list} aria-live="polite">
        {steps.length === 0 ? (
          <li className={styles.step} data-state="running">
            <span className={styles.icon}>
              <Spinner size="sm" />
            </span>
            <div className={styles.body}>
              <p className={styles.label}>{COPY.starting}</p>
            </div>
          </li>
        ) : (
          steps.map((step) => <StepRow key={step.id} step={step} now={now} />)
        )}
      </ol>
    </section>
  );
}
