'use client';

import { useState } from 'react';
import { HiOutlineArrowDownTray } from 'react-icons/hi2';
import { Button, Chip } from '@/common/ui';
import { getAudioTrackCaptions, type AudioTrackDetail, type CaptionWord } from '../api/audio-tracks.api';
import { downloadText, formatMs } from '../lib/audioLabels';
import styles from '../styles/AudioWorkspace.module.css';

/** Same grouping as the server's SRT: at most this many words per line. */
const WORDS_PER_LINE = 7;

const COPY = {
  download: 'Descargar .srt',
  empty: 'Mezcla la pista para obtener los subtítulos con el tiempo exacto de cada palabra.',
  hint: 'Toca una palabra para oír la mezcla desde ahí. El video usa estos tiempos en lugar de estimarlos.',
  words: (count: number) => `${count} palabras`,
};

const linesOf = (words: CaptionWord[]): CaptionWord[][] => {
  const lines: CaptionWord[][] = [];
  let line: CaptionWord[] = [];
  for (const word of words) {
    line.push(word);
    if (line.length >= WORDS_PER_LINE || /[.!?…]$/.test(word.text)) {
      lines.push(line);
      line = [];
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
};

const slugOf = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'pista';

/** Word timestamps from the mix, with a player that follows along and the SRT download. */
export function AudioCaptionsView({ track, onError }: { track: AudioTrackDetail; onError: (error: Error) => void }) {
  const [player, setPlayer] = useState<HTMLAudioElement | null>(null);
  const [nowMs, setNowMs] = useState(-1);
  const [downloading, setDownloading] = useState(false);

  if (track.captions.length === 0) return <p className={styles.hint}>{COPY.empty}</p>;

  const download = async () => {
    setDownloading(true);
    try {
      const { srt } = await getAudioTrackCaptions(track.id);
      downloadText(`${slugOf(track.title)}.srt`, srt, 'application/x-subrip');
    } catch (error) {
      onError(error as Error);
    } finally {
      setDownloading(false);
    }
  };

  const seek = (word: CaptionWord) => {
    if (!player) return;
    player.currentTime = word.startMs / 1000;
    void player.play().catch(() => undefined);
  };

  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        <span className={styles.hint}>{COPY.words(track.captions.length)}</span>
        <span className={styles.spacer} />
        <Button size="sm" variant="secondary" iconStart={<HiOutlineArrowDownTray />} loading={downloading} onClick={() => void download()}>
          {COPY.download}
        </Button>
      </div>
      {track.previewUrl && (
        <audio
          ref={setPlayer}
          className={styles.playerWide}
          controls
          preload="none"
          src={track.previewUrl}
          onTimeUpdate={(event) => setNowMs(event.currentTarget.currentTime * 1000)}
        />
      )}
      <p className={styles.muted}>{COPY.hint}</p>
      <ol className={styles.captionLines}>
        {linesOf(track.captions).map((line) => (
          <li key={`${line[0].startMs}-${line[0].text}`} className={styles.captionLine}>
            <span className={styles.captionTime}>{formatMs(line[0].startMs)}</span>
            <span>
              {line.map((word) => (
                <Chip
                  key={`${word.startMs}-${word.text}`}
                  className={styles.word}
                  data-active={nowMs >= word.startMs && nowMs < word.endMs}
                  onClick={() => seek(word)}
                >
                  {word.text}
                </Chip>
              ))}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
