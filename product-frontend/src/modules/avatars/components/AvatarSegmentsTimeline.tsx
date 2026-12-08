'use client';

import { HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi2';
import { Button, Chip, ChipGroup, IconButton, Input, Select } from '@/common/ui';
import type { OverlaySegment } from '../api/avatarOverlay.api';
import styles from '../styles/AvatarOverlay.module.css';

export interface ShotOption {
  slot: string;
  label: string;
}

export interface AvatarSegmentsTimelineProps {
  duration: number;
  peaks: readonly number[];
  segments: OverlaySegment[];
  /** Approved shots that can be held in a `shot` segment. */
  poses: readonly ShotOption[];
  /** Approved 3/4 angles a `talk` segment can use. */
  angles: readonly ShotOption[];
  time: number;
  onSeek: (seconds: number) => void;
  onChange: (segments: OverlaySegment[]) => void;
  disabled?: boolean;
}

const COPY = {
  title: 'Tramos',
  hint: 'Fuera de los tramos el avatar habla con la voz. Un tramo de toma sostiene una pose o recorre varias.',
  wave: 'Onda de la narración: toca para mover el cursor',
  add: 'Tramo en el cursor',
  mode: 'Tipo',
  talk: 'Hablar',
  shot: 'Toma',
  start: 'Desde (s)',
  end: 'Hasta (s)',
  angle: 'Ángulo',
  front: 'De frente',
  poses: 'Tomas del tramo',
  hold: 'Segundos por toma',
  remove: 'Quitar tramo',
  empty: 'Sin tramos: el avatar habla todo el video.',
};

const round = (value: number): number => Math.round(value * 10) / 10;

/** Waveform with the segments on top, and the list to edit them (AV-3.3, AV-4.4). */
export function AvatarSegmentsTimeline(props: AvatarSegmentsTimelineProps) {
  const { duration, segments, onChange } = props;
  const update = (index: number, patch: Partial<OverlaySegment>) =>
    onChange(segments.map((segment, at) => (at === index ? { ...segment, ...patch } : segment)));
  const add = () => {
    const start = round(Math.min(props.time, Math.max(0, duration - 0.5)));
    const pose = props.poses[0]?.slot;
    onChange([
      ...segments,
      pose
        ? { start, end: round(Math.min(duration, start + 2)), mode: 'shot', shotSlots: [pose] }
        : { start, end: round(Math.min(duration, start + 2)), mode: 'talk' },
    ]);
  };
  const bars = props.peaks.length || 1;

  return (
    <section className={styles.timeline} aria-label={COPY.title}>
      <div className={styles.timelineHead}>
        <h3 className={styles.subTitle}>{COPY.title}</h3>
        <Button
          size="sm"
          variant="secondary"
          iconStart={<HiOutlinePlus />}
          onClick={add}
          disabled={props.disabled}
        >
          {COPY.add}
        </Button>
      </div>
      <p className={styles.hint}>{COPY.hint}</p>
      <div
        role="slider"
        tabIndex={0}
        className={styles.wave}
        aria-label={COPY.wave}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 10) / 10}
        aria-valuenow={Math.round(props.time * 10) / 10}
        onClick={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          props.onSeek(((event.clientX - rect.left) / rect.width) * duration);
        }}
        onKeyDown={event => {
          const step = event.key === 'ArrowRight' ? 0.5 : event.key === 'ArrowLeft' ? -0.5 : 0;
          if (step === 0) return;
          event.preventDefault();
          props.onSeek(Math.min(duration, Math.max(0, props.time + step)));
        }}
      >
        <svg
          viewBox={`0 0 ${bars} 1`}
          preserveAspectRatio="none"
          className={styles.waveSvg}
          aria-hidden
        >
          {segments.map((segment, index) => (
            <rect
              key={`s${index}`}
              className={segment.mode === 'shot' ? styles.segShot : styles.segTalk}
              x={(segment.start / duration) * bars}
              width={((segment.end - segment.start) / duration) * bars}
              y={0}
              height={1}
            />
          ))}
          {props.peaks.map((peak, index) => (
            <rect
              key={index}
              className={styles.peak}
              x={index + 0.15}
              width={0.7}
              y={(1 - peak) / 2}
              height={Math.max(peak, 0.02)}
            />
          ))}
          <rect
            className={styles.cursor}
            x={(props.time / duration) * bars}
            width={bars / 400}
            y={0}
            height={1}
          />
        </svg>
      </div>
      {segments.length === 0 && <p className={styles.hint}>{COPY.empty}</p>}
      <ol className={styles.segments}>
        {segments.map((segment, index) => (
          <li key={index} className={styles.segment}>
            <div className={styles.segmentRow}>
              <Select
                label={COPY.mode}
                value={segment.mode}
                disabled={props.disabled}
                onChange={event =>
                  update(
                    index,
                    event.target.value === 'shot'
                      ? { mode: 'shot', shotSlots: props.poses[0] ? [props.poses[0].slot] : [] }
                      : { mode: 'talk', shotSlots: [] },
                  )
                }
                options={[
                  { value: 'talk', label: COPY.talk },
                  { value: 'shot', label: COPY.shot, disabled: props.poses.length === 0 },
                ]}
              />
              <Input
                label={COPY.start}
                type="number"
                step={0.1}
                min={0}
                max={duration}
                value={segment.start}
                disabled={props.disabled}
                onChange={event => update(index, { start: Number(event.target.value) })}
              />
              <Input
                label={COPY.end}
                type="number"
                step={0.1}
                min={0}
                max={duration}
                value={segment.end}
                disabled={props.disabled}
                onChange={event => update(index, { end: Number(event.target.value) })}
              />
              <IconButton
                aria-label={COPY.remove}
                icon={<HiOutlineTrash />}
                disabled={props.disabled}
                onClick={() => onChange(segments.filter((_, at) => at !== index))}
              />
            </div>
            {segment.mode === 'talk' && props.angles.length > 0 && (
              <Select
                label={COPY.angle}
                value={segment.shotSlots?.[0] ?? ''}
                disabled={props.disabled}
                onChange={event =>
                  update(index, { shotSlots: event.target.value ? [event.target.value] : [] })
                }
                options={[
                  { value: '', label: COPY.front },
                  ...props.angles.map(angle => ({ value: angle.slot, label: angle.label })),
                ]}
              />
            )}
            {segment.mode === 'shot' && (
              <>
                <ChipGroup label={COPY.poses}>
                  {props.poses.map(pose => {
                    const chosen = segment.shotSlots ?? [];
                    const on = chosen.includes(pose.slot);
                    return (
                      <Chip
                        key={pose.slot}
                        selected={on}
                        disabled={props.disabled}
                        onClick={() =>
                          update(index, {
                            shotSlots: on
                              ? chosen.filter(slot => slot !== pose.slot)
                              : [...chosen, pose.slot],
                          })
                        }
                      >
                        {pose.label}
                      </Chip>
                    );
                  })}
                </ChipGroup>
                {(segment.shotSlots?.length ?? 0) > 1 && (
                  <Input
                    label={COPY.hold}
                    type="number"
                    step={0.1}
                    min={0.1}
                    value={segment.secondsPerShot ?? ''}
                    disabled={props.disabled}
                    onChange={event =>
                      update(index, {
                        secondsPerShot: event.target.value ? Number(event.target.value) : undefined,
                      })
                    }
                  />
                )}
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
