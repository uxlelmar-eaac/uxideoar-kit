'use client';

import React, { useId } from 'react';
import { HiCheckCircle, HiOutlineSparkles } from 'react-icons/hi2';
import { Badge, Radio } from '@/common/ui';
import type { BriefAngle } from '../api/research.api';
import styles from '../styles/BriefSections.module.css';

const COPY = {
  title: '¿Cómo abrimos el video?',
  description:
    'Cada enfoque cuenta la misma historia desde otro lugar. El que elijas va primero en lo que recibe el guion, que arranca por ahí.',
  option: (n: number) => `Enfoque ${n}`,
  why: 'Por qué funciona',
  chosen: 'Elegido',
  none: 'Que el guion decida',
  noneDescription: 'El guion recibe los enfoques como ideas y elige el que mejor encaje.',
  summaryChosen: 'El guion abrirá con:',
  summaryNone: 'Sin enfoque elegido: el guion decide.',
};

export interface AnglePickerProps {
  angles: BriefAngle[];
  chosenAngleId: string | null;
  onChoose: (angleId: string | null) => void;
}

/** Single choice between the brief's angles, with a "let the script decide" option and a clear outcome line. */
export function AnglePicker({ angles, chosenAngleId, onChoose }: AnglePickerProps) {
  const name = useId();
  const titleId = useId();
  const chosen = angles.find((angle) => angle.id === chosenAngleId) ?? null;

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <header className={styles.sectionHeader}>
        <h2 id={titleId} className={styles.sectionTitle}>
          {COPY.title}
        </h2>
        <p className={styles.sectionDescription}>{COPY.description}</p>
      </header>

      <div role="radiogroup" aria-labelledby={titleId} className={styles.angles}>
        {angles.map((angle, index) => {
          const selected = angle.id === chosenAngleId;
          return (
            <Radio
              key={angle.id}
              name={name}
              checked={selected}
              onChange={() => onChoose(angle.id)}
              className={styles.angleCard}
              label={
                <span className={styles.angleHead}>
                  <span className={styles.angleNumber}>{COPY.option(index + 1)}</span>
                  {selected && (
                    <Badge tone="brand" emphasis="solid" icon={<HiCheckCircle />}>
                      {COPY.chosen}
                    </Badge>
                  )}
                  <span className={styles.angleHook}>{angle.hook}</span>
                </span>
              }
              description={
                angle.pitch ? (
                  <span className={styles.anglePitch}>
                    <strong>{COPY.why}:</strong> {angle.pitch}
                  </span>
                ) : undefined
              }
            />
          );
        })}
        <Radio
          name={name}
          checked={!chosen}
          onChange={() => onChoose(null)}
          className={[styles.angleCard, styles.angleNone].join(' ')}
          label={<span className={styles.angleHook}>{COPY.none}</span>}
          description={COPY.noneDescription}
        />
      </div>

      <p className={styles.outcome} data-chosen={Boolean(chosen)} role="status">
        <HiOutlineSparkles aria-hidden="true" />
        {chosen ? (
          <span>
            {COPY.summaryChosen} <strong>«{chosen.hook}»</strong>
          </span>
        ) : (
          <span>{COPY.summaryNone}</span>
        )}
      </p>
    </section>
  );
}
