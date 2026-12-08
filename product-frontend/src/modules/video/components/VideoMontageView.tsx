'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HiOutlinePause, HiOutlinePlay } from 'react-icons/hi2';
import { Button, Skeleton } from '@/common/ui';
import type { CaptionWord } from '@/modules/audio/api/audio-tracks.api';
import SceneLiveMonitor from '@/modules/studio/components/SceneLiveMonitor';
import type { SceneMotion, SceneTransition } from '@/modules/studio/lib/studioScene';
import {
  MontageSubtitles,
  useVideoBurnsSubtitles,
} from '@/modules/subtitles/components/MontageSubtitles';
import { formatOfTemplate } from '@/modules/subtitles/lib/previewAss';
import type { VideoDetail } from '../api/videos.api';
import { useVideoSceneClips, useVideoTimeline } from '../hooks/useVideo';
import { assetContentUrl, formatMs } from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';
import { frameShapeOf } from './RenderJobCard';
import { defaultAnimationFor } from './VideoAnimationCard';

const COPY = {
  loading: 'Armando el montaje…',
  error: 'No se pudo armar el montaje.',
  empty: 'Este video aún no tiene texto: elige un proyecto o un guion en la base.',
  scenes: 'Escenas',
  voice: 'Voz',
  captions: 'Subtítulos',
  cuts: 'Cortes',
  autoVoice: 'Voz automática al renderizar',
  narration: 'Narración',
  play: 'Reproducir',
  pause: 'Pausar',
  hint: 'Toca una escena o un corte para saltar a ese momento. Sin pista mezclada, el tiempo es una estimación por longitud de texto.',
  cover: 'Portada',
};

const LINE_WORDS = 7;
const LINE_GAP_MS = 600;
const CLOCK_TICK_MS = 100;

export interface CaptionLine {
  startMs: number;
  endMs: number;
  words: CaptionWord[];
}

/** Groups timed words into on-screen lines: a long pause or a full line starts a new one. */
export function captionLinesOf(words: readonly CaptionWord[]): CaptionLine[] {
  const lines: CaptionLine[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last && last.words.length < LINE_WORDS && word.startMs - last.endMs < LINE_GAP_MS) {
      last.words.push(word);
      last.endMs = word.endMs;
    } else {
      lines.push({ startMs: word.startMs, endMs: word.endMs, words: [word] });
    }
  }
  return lines;
}

/** Live monitor of the montage and its timeline: scenes, voice, captions and cuts on one ruler. */
export function VideoMontageView({ video }: { video: VideoDetail }) {
  const timeline = useVideoTimeline(video.id);
  const sceneClips = useVideoSceneClips(video.id, video.animation?.mode !== 'none' && video.animation?.mode !== 'local');
  const usesClips = (video.animation ?? defaultAnimationFor(sceneClips.data?.providers ?? [])).mode === 'ai';
  const usesKinds = video.animation?.mode === 'rich';
  const kindOf = useMemo(
    () => new Map((sceneClips.data?.clips ?? []).map((clip) => [clip.index, clip.kind ?? undefined])),
    [sceneClips.data],
  );
  const clipUrlOf = useMemo(() => {
    const urls = new Map<number, string>();
    if (!usesClips) return urls;
    for (const clip of sceneClips.data?.clips ?? []) {
      if (clip.backgroundId !== null && clip.clipUrl) urls.set(clip.backgroundId, clip.clipUrl);
    }
    return urls;
  }, [usesClips, sceneClips.data]);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [atMs, setAtMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const data = timeline.data;
  const durationMs = Math.max(1, data?.durationMs ?? 1);
  const lines = useMemo(() => captionLinesOf(data?.words ?? []), [data?.words]);
  const burns = useVideoBurnsSubtitles(video.id);
  const atMsRef = useRef(atMs);
  atMsRef.current = atMs;
  // Subtitles follow the narration player frame by frame (or the text clock without a track).
  const clock = useCallback(
    () => (audioRef.current ? audioRef.current.currentTime * 1000 : atMsRef.current),
    [],
  );

  useEffect(() => {
    if (!playing || data?.audioUrl) return;
    const started = performance.now() - atMs;
    const timer = window.setInterval(() => {
      const next = performance.now() - started;
      if (next >= durationMs) {
        setAtMs(durationMs);
        setPlaying(false);
      } else {
        setAtMs(next);
      }
    }, CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
    // The clock restarts from the current position only when play toggles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, data?.audioUrl, durationMs]);

  if (timeline.isLoading) {
    return (
      <div className={styles.stack}>
        <p className={styles.hint}>{COPY.loading}</p>
        <Skeleton variant="block" height="16rem" />
      </div>
    );
  }
  if (timeline.isError || !data) return <p className={styles.error}>{COPY.error}</p>;
  if (data.scenes.length === 0) return <p className={styles.hint}>{COPY.empty}</p>;

  const seek = (ms: number) => {
    setAtMs(ms);
    if (audioRef.current) audioRef.current.currentTime = ms / 1000;
  };
  const toggle = () => {
    const audio = audioRef.current;
    if (audio) {
      if (audio.paused) void audio.play();
      else audio.pause();
      return;
    }
    if (atMs >= durationMs) setAtMs(0);
    setPlaying((value) => !value);
  };

  const scene = data.scenes.find((entry) => atMs >= entry.startMs && atMs < entry.endMs) ?? data.scenes[data.scenes.length - 1];
  const line = lines.find((entry) => atMs >= entry.startMs && atMs <= entry.endMs + 300) ?? null;
  const percent = (ms: number) => `${Math.min(100, (ms / durationMs) * 100)}%`;
  const span = (startMs: number, endMs: number) => ({
    left: percent(startMs),
    width: `max(4px, ${Math.max(0, ((endMs - startMs) / durationMs) * 100)}%)`,
  });
  const playhead = <span className={styles.playhead} style={{ left: percent(atMs) }} aria-hidden />;
  const primaryFormat = video.formats[0] ?? 'explainer-horizontal';

  return (
    <div className={styles.stack}>
      <div className={styles.monitorWrap} data-format={frameShapeOf(primaryFormat)}>
        <SceneLiveMonitor
          sceneText={scene.index === 0 ? video.title : scene.text}
          sceneIndex={scene.index}
          sceneKey={`${scene.index}`}
          backgroundUrl={scene.backgroundId ? assetContentUrl(scene.backgroundId) : undefined}
          clipUrl={scene.backgroundId ? clipUrlOf.get(scene.backgroundId) : undefined}
          kind={usesKinds ? kindOf.get(scene.index) : undefined}
          isPlaying={playing}
          lookId={video.lookId ?? undefined}
          motion={scene.motion as SceneMotion | undefined}
          transition={scene.transition as SceneTransition | undefined}
          textPosition={burns ? 'hidden' : undefined}
          overlay={
            <MontageSubtitles
              videoId={video.id}
              lines={lines}
              format={formatOfTemplate(primaryFormat)}
              clock={clock}
            />
          }
        />
        {data.audioUrl ? (
          <audio
            ref={audioRef}
            className={styles.player}
            controls
            preload="metadata"
            src={data.audioUrl}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(event) => setAtMs(event.currentTarget.currentTime * 1000)}
          />
        ) : (
          <div className={styles.row}>
            <Button
              size="sm"
              variant="secondary"
              iconStart={playing ? <HiOutlinePause /> : <HiOutlinePlay />}
              onClick={toggle}
            >
              {playing ? COPY.pause : COPY.play}
            </Button>
            <span className={styles.muted}>
              {formatMs(atMs)} / {formatMs(durationMs)}
            </span>
          </div>
        )}
      </div>

      <div className={styles.timeline}>
        <div className={styles.lane}>
          <span className={styles.laneTitle}>{COPY.scenes}</span>
          <div className={styles.laneTrack}>
            {data.scenes.map((entry) => (
              <Button
                key={entry.index}
                variant="ghost"
                size="sm"
                className={styles.bar}
                data-tone={entry.index === 0 ? 'cover' : undefined}
                data-active={entry.index === scene.index}
                style={span(entry.startMs, entry.endMs)}
                title={entry.index === 0 ? COPY.cover : entry.text}
                onClick={() => seek(entry.startMs)}
              >
                {entry.index === 0 ? COPY.cover : entry.index}
              </Button>
            ))}
            {playhead}
          </div>
        </div>
        <div className={styles.lane}>
          <span className={styles.laneTitle}>{COPY.voice}</span>
          <div className={styles.laneTrack}>
            {data.audioUrl ? (
              <span className={styles.bar} data-tone="voice" style={span(0, data.words[data.words.length - 1]?.endMs ?? durationMs)}>
                {video.audioTrack?.title ?? COPY.narration}
              </span>
            ) : (
              <span className={styles.bar} data-tone="missing" style={span(0, durationMs)}>
                {COPY.autoVoice}
              </span>
            )}
            {playhead}
          </div>
        </div>
        <div className={styles.lane}>
          <span className={styles.laneTitle}>{COPY.captions}</span>
          <div className={styles.laneTrack}>
            {lines.map((entry) => (
              <Button
                key={entry.startMs}
                variant="ghost"
                size="sm"
                className={styles.bar}
                data-tone="caption"
                data-active={entry === line}
                style={span(entry.startMs, entry.endMs)}
                title={entry.words.map((word) => word.text).join(' ')}
                onClick={() => seek(entry.startMs)}
              >
                {entry.words[0]?.text}
              </Button>
            ))}
            {playhead}
          </div>
        </div>
        {video.cuts.length > 0 && (
          <div className={styles.lane}>
            <span className={styles.laneTitle}>{COPY.cuts}</span>
            <div className={styles.laneTrack}>
              {video.cuts.map((cut) => (
                <Button
                  key={cut.id}
                  variant="ghost"
                  size="sm"
                  className={styles.bar}
                  data-tone="cut"
                  style={span(cut.startMs, cut.endMs)}
                  title={cut.title}
                  onClick={() => seek(cut.startMs)}
                >
                  {cut.title}
                </Button>
              ))}
              {playhead}
            </div>
          </div>
        )}
        <div className={styles.ruler} aria-hidden>
          <span>0:00</span>
          <span>{formatMs(durationMs / 2)}</span>
          <span>{formatMs(durationMs)}</span>
        </div>
      </div>
      <p className={styles.muted}>{COPY.hint}</p>
    </div>
  );
}
