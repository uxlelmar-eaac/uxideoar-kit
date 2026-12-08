'use client';

import { HiArrowDownTray, HiOutlineFilm } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import type { Asset } from '@/modules/assets/api/assets.api';
import type { StudioLibraryEntry } from '../lib/studioLibrary';
import type { StudioSectionId } from '../lib/studioSections';
import styles from '../styles/StudioLibrary.module.css';

const EXCERPT_LENGTH = 280;
const SCENE_THUMBNAILS = 4;
/** Average narration pace used to estimate how long a script runs. */
const NARRATION_WORDS_PER_MINUTE = 150;

const excerptOf = (markdown: string): string => {
  const plain = markdown.replace(/[#>*_`[\]]/g, '').replace(/\s+/g, ' ').trim();
  return plain.length > EXCERPT_LENGTH ? `${plain.slice(0, EXCERPT_LENGTH)}…` : plain;
};

function ScriptStats({ text }: { text: string }) {
  const words = text.split(/\s+/).filter(Boolean).length;
  const seconds = Math.round((words / NARRATION_WORDS_PER_MINUTE) * 60);
  return (
    <span className={styles.meta}>
      {`${words} palabras · ~${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min`}
    </span>
  );
}

function ScenesPreview({ entry, imageById }: { entry: StudioLibraryEntry; imageById: Map<number, Asset> }) {
  const scenes = entry.scenes ?? [];
  return (
    <>
      <span className={styles.meta}>{`${scenes.length} escenas`}</span>
      <ul className={styles.sceneStrip}>
        {scenes.slice(0, SCENE_THUMBNAILS).map((scene, index) => {
          const image = scene.backgroundId !== null ? imageById.get(scene.backgroundId) : undefined;
          return (
            <li key={index} className={styles.sceneThumb} title={scene.text}>
              {image ? <img alt="" src={image.url} loading="lazy" /> : <span>{index + 1}</span>}
            </li>
          );
        })}
      </ul>
      {scenes[0] && <p className={styles.excerpt}>{excerptOf(scenes[0].text)}</p>}
    </>
  );
}

function VideoPreview({ entry }: { entry: StudioLibraryEntry }) {
  return (
    <>
      <span className={styles.videoThumb}>
        {entry.coverUrl ? <img alt="" src={entry.coverUrl} loading="lazy" /> : <HiOutlineFilm aria-hidden />}
      </span>
      {entry.videoUrl && (
        <div className={styles.actions}>
          <Button asChild size="sm" variant="primary" iconStart={<HiArrowDownTray aria-hidden />}>
            <a download href={entry.videoUrl}>MP4</a>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <a href={entry.videoUrl} target="_blank" rel="noreferrer">
              Ver
            </a>
          </Button>
        </div>
      )}
    </>
  );
}

/** What a ready project shows on each section page. */
export function StudioLibraryPreview({
  sectionId,
  entry,
  imageById,
}: {
  sectionId: StudioSectionId;
  entry: StudioLibraryEntry;
  imageById: Map<number, Asset>;
}) {
  if (sectionId === 'scenes') return <ScenesPreview entry={entry} imageById={imageById} />;
  if (sectionId === 'video') return <VideoPreview entry={entry} />;
  if (sectionId === 'sound') return <span className={styles.meta}>Voz lista para el video</span>;
  if (!entry.text) return null;
  return (
    <>
      {sectionId === 'script' && <ScriptStats text={entry.text} />}
      <p className={styles.excerpt}>{excerptOf(entry.text)}</p>
    </>
  );
}

/** Audio library of the voice and music page: narrations and background tracks. */
export function StudioAudioList({ audios }: { audios: Asset[] }) {
  return (
    <ul className={styles.audioList}>
      {audios.map((audio) => (
        <li key={audio.id} className={styles.audioItem}>
          <span className={styles.cardTitle}>{audio.name}</span>
          <audio controls preload="none" src={audio.url} />
        </li>
      ))}
    </ul>
  );
}
