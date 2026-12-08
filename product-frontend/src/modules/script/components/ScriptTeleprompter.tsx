'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HiArrowPath, HiArrowsPointingIn, HiArrowsPointingOut, HiPause, HiPlay } from 'react-icons/hi2';
import { IconButton } from '@/common/ui';
import type { ScriptBlock } from '../api/scripts.api';
import { BLOCK_KIND_LABEL, WORDS_PER_MINUTE, countWords, toNarration } from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';

const MIN_WPM = 100;
const MAX_WPM = 200;
const WPM_STEP = 10;

const COPY = {
  label: 'Lectura del guion',
  play: 'Leer',
  pause: 'Pausar',
  restart: 'Volver al inicio',
  fullscreen: 'Pantalla completa',
  exitFullscreen: 'Salir de pantalla completa',
  speed: 'Velocidad',
  wpm: (wpm: number) => `${wpm} palabras/min`,
  remaining: (seconds: number) => `quedan ${clock(seconds)}`,
  empty: 'No hay texto que leer todavía.',
  keys: 'Espacio lee o pausa · ↑↓ cambian la velocidad',
};

function clock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** «Lectura»: a teleprompter that scrolls at narration speed, to rehearse or record the voice. */
export function ScriptTeleprompter({ blocks }: { blocks: ScriptBlock[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [wpm, setWpm] = useState(WORDS_PER_MINUTE);
  const [fullscreen, setFullscreen] = useState(false);
  const words = countWords(toNarration(blocks));
  const totalSeconds = (words / wpm) * 60;
  const visible = blocks.filter((block) => block.text.trim());

  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      const node = scrollRef.current;
      if (node && totalSeconds > 0) {
        const distance = node.scrollHeight - node.clientHeight;
        node.scrollTop = Math.min(distance, node.scrollTop + (distance / totalSeconds) * delta);
        if (node.scrollTop >= distance - 1) {
          setPlaying(false);
          return;
        }
      }
      setElapsed((current) => current + delta);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, totalSeconds]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const restart = () => {
    setPlaying(false);
    setElapsed(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void rootRef.current?.requestFullscreen?.();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === ' ') {
      event.preventDefault();
      setPlaying((current) => !current);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setWpm((current) => Math.min(MAX_WPM, current + WPM_STEP));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setWpm((current) => Math.max(MIN_WPM, current - WPM_STEP));
    }
  };

  return (
    <div ref={rootRef} className={styles.prompter} role="region" aria-label={COPY.label} tabIndex={0} onKeyDown={onKeyDown}>
      <div className={styles.prompterBar}>
        <IconButton
          aria-label={playing ? COPY.pause : COPY.play}
          icon={playing ? <HiPause /> : <HiPlay />}
          variant="primary"
          disabled={words === 0}
          onClick={() => setPlaying((current) => !current)}
        />
        <IconButton aria-label={COPY.restart} icon={<HiArrowPath />} onClick={restart} />
        <span className={styles.clock}>{clock(elapsed)}</span>
        <span>{COPY.remaining(totalSeconds - elapsed)}</span>
        <label className={styles.speed}>
          {COPY.speed}
          <input
            type="range"
            min={MIN_WPM}
            max={MAX_WPM}
            step={WPM_STEP}
            value={wpm}
            onChange={(event) => setWpm(Number(event.target.value))}
            aria-valuetext={COPY.wpm(wpm)}
          />
          <span>{COPY.wpm(wpm)}</span>
        </label>
        <span className={styles.spacer} />
        <span>{COPY.keys}</span>
        <IconButton
          aria-label={fullscreen ? COPY.exitFullscreen : COPY.fullscreen}
          icon={fullscreen ? <HiArrowsPointingIn /> : <HiArrowsPointingOut />}
          onClick={toggleFullscreen}
        />
      </div>
      <div ref={scrollRef} className={styles.prompterScroll}>
        <div className={styles.prompterText}>
          {visible.length === 0 && <p>{COPY.empty}</p>}
          {visible.map((block) => (
            <p key={block.id} className={styles.prompterBlock}>
              <span className={styles.prompterKind}>{BLOCK_KIND_LABEL[block.kind]}</span>
              {block.text}
            </p>
          ))}
        </div>
      </div>
      <div className={styles.prompterGuide} aria-hidden="true" />
    </div>
  );
}
