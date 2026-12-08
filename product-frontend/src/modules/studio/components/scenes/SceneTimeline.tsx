'use client';

import { useEffect } from 'react';
import { Button } from '@/common/ui';
import { useScenePlayhead } from '../../hooks/useScenePlayhead';
import { useScenePreviewAudio } from '../../hooks/useScenePreviewAudio';
import { sceneStoryboardCopy as COPY } from '../../i18n/sceneStoryboard.es';
import { stillUrlOf, type SceneAsset } from '../../lib/sceneAssets';
import type { StudioScene } from '../../lib/studioScene';
import styles from '../../styles/SceneStoryboard.module.css';
import SceneLiveMonitor from '../SceneLiveMonitor';

export type SceneTimelineProps = {
  /** Scenes with text, in video order: what the render cuts. */
  scenes: readonly StudioScene[];
  /** Seconds per scene, from `sceneSecondsFor`. */
  seconds: readonly number[];
  assets?: readonly SceneAsset[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  disabled?: boolean;
  narrationUrl?: string | null;
  musicUrl?: string | null;
  /** Choose a scene to attach as chat reference (Sloth-style). */
  onReferScene?: (index: number) => void;
  /** Builtin card id for live monitor CSS shell. */
  styleId?: string;
  lookId?: string;
};

function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const whole = Math.floor(safe);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Live monitor, transport and a strip as long as each scene lasts in the
 * render. Clicking a cell selects that scene for editing and jumps to it.
 */
export default function SceneTimeline({
  scenes,
  seconds,
  assets = [],
  selectedId = null,
  onSelect,
  disabled = false,
  narrationUrl = null,
  musicUrl = null,
  onReferScene,
  styleId,
  lookId,
}: SceneTimelineProps) {
  const playhead = useScenePlayhead(seconds);
  useScenePreviewAudio(narrationUrl, musicUrl, playhead.currentSeconds, playhead.isPlaying);
  const selectedIndex = scenes.findIndex(scene => scene.id === selectedId);
  const { isPlaying, seekToScene } = playhead;

  useEffect(() => {
    if (!isPlaying && selectedIndex >= 0) seekToScene(selectedIndex);
    // Only a new selection moves the playhead; playing must not snap back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex]);

  if (scenes.length === 0) {
    return (
      <section aria-label={COPY.title} className={styles.root}>
        <p className={styles.empty}>{COPY.empty}</p>
      </section>
    );
  }

  const activeIndex = Math.max(0, playhead.activeIndex);
  const active = scenes[activeIndex];
  const fillPercent =
    playhead.totalSeconds > 0 ? (playhead.currentSeconds / playhead.totalSeconds) * 100 : 0;

  const seekFromTrack = (clientX: number, track: HTMLElement) => {
    const box = track.getBoundingClientRect();
    if (box.width <= 0 || playhead.totalSeconds <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
    playhead.seek(ratio * playhead.totalSeconds);
  };

  return (
    <section aria-label={COPY.title} className={styles.root}>
      <div className={styles.head}>
        <h3 className={styles.title}>{COPY.title}</h3>
        <div className={styles.transport}>
          <Button
            disabled={disabled || playhead.totalSeconds <= 0}
            onClick={playhead.toggle}
            variant="secondary"
          >
            {playhead.isPlaying ? COPY.pause : COPY.play}
          </Button>
          <span className={styles.clock}>
            {COPY.clock(formatClock(playhead.currentSeconds), formatClock(playhead.totalSeconds))}
          </span>
        </div>
      </div>

      <SceneLiveMonitor
        backgroundUrl={stillUrlOf(assets, active?.backgroundId)}
        isPlaying={playhead.isPlaying}
        kind={active?.kind}
        lookId={lookId}
        motion={active?.motion}
        sceneIndex={activeIndex}
        sceneKey={active?.id}
        sceneText={active?.text ?? ''}
        styleId={styleId}
        textPosition={active?.textPosition}
        transition={active?.transition}
      />

      <div className={styles.strip} role="list">
        {scenes.map((scene, index) => {
          const span = playhead.spans[index];
          const url = stillUrlOf(assets, scene.backgroundId);
          const playing = playhead.activeIndex === index;
          const selected = scene.id === selectedId;
          return (
            <div
              aria-current={playing ? 'true' : undefined}
              aria-label={COPY.sceneCell(index)}
              className={[
                styles.cell,
                playing ? styles.cellActive : '',
                selected ? styles.cellSelected : '',
              ]
                .filter(Boolean)
                .join(' ')}
              key={scene.id}
              role="listitem"
              style={{
                flexGrow: span?.durationSeconds ?? 1,
                backgroundImage: url ? `url(${url})` : undefined,
              }}
            >
              <Button
                aria-label={COPY.goTo(index)}
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => {
                  onSelect?.(scene.id);
                  playhead.seekToScene(index);
                }}
                size="sm"
                variant="secondary"
              >
                {index + 1}
              </Button>
              <p className={styles.cellText}>{scene.text.trim() || '—'}</p>
              <div className={styles.cellMeta}>
                <span className={styles.cellIndex}>{`${span?.durationSeconds ?? 0} s`}</span>
                {onReferScene && (
                  <Button
                    aria-label={COPY.referToChat(index)}
                    disabled={disabled}
                    onClick={() => onReferScene(index)}
                    size="sm"
                    variant="ghost"
                  >
                    {COPY.referHint}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div
        aria-label={COPY.scrub}
        aria-valuemax={playhead.totalSeconds}
        aria-valuemin={0}
        aria-valuenow={playhead.currentSeconds}
        className={styles.track}
        onClick={event => seekFromTrack(event.clientX, event.currentTarget)}
        onKeyDown={event => {
          if (event.key === 'ArrowRight') playhead.seek(playhead.currentSeconds + 1);
          else if (event.key === 'ArrowLeft') playhead.seek(playhead.currentSeconds - 1);
          else return;
          event.preventDefault();
        }}
        onPointerDown={event => {
          if (disabled) return;
          const track = event.currentTarget;
          track.setPointerCapture(event.pointerId);
          seekFromTrack(event.clientX, track);
        }}
        onPointerMove={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          seekFromTrack(event.clientX, event.currentTarget);
        }}
        role="slider"
        tabIndex={0}
      >
        <div className={styles.trackFill} style={{ width: `${fillPercent}%` }} />
        <div className={styles.playhead} style={{ left: `${fillPercent}%` }} />
      </div>
    </section>
  );
}
