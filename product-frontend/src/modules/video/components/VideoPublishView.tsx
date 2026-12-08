'use client';

import { useEffect, useState } from 'react';
import { HiOutlineClipboardDocument, HiOutlineSparkles, HiPlus, HiXMark } from 'react-icons/hi2';
import { Button, IconButton, Input, Tabs, Textarea } from '@/common/ui';
import type { PlatformCopy, PublishChapter, PublishPlatform, VideoDetail } from '../api/videos.api';
import type { VideoDraftPatch } from '../hooks/useVideoDraft';
import { PLATFORM_LABEL, PUBLISH_PLATFORMS, chapterStamp, copyText, parseStamp } from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';

const COPY = {
  platforms: 'Plataforma',
  generate: (platform: string) => `Escribir para ${platform} con IA`,
  generating: 'Escribiendo…',
  hint: 'La IA parte del guion y de las escenas; los capítulos de YouTube caen donde empieza cada escena.',
  title: 'Título',
  description: 'Descripción',
  hashtags: 'Hashtags',
  hashtagsHint: 'Separados por espacios.',
  chapters: 'Capítulos',
  chaptersHint: 'El primero empieza en 0:00. YouTube pide al menos tres de 10 s o más.',
  addChapter: 'Añadir capítulo',
  removeChapter: 'Quitar capítulo',
  at: 'Momento',
  chapterTitle: 'Título del capítulo',
  newChapter: 'Capítulo',
  copyTitle: 'Copiar título',
  copyDescription: 'Copiar descripción',
  copyHashtags: 'Copiar hashtags',
  copied: 'Copiado al portapapeles',
  copyFailed: 'No se pudo copiar; selecciona el texto a mano.',
  titleCount: (count: number, max: number) => `${count}/${max}`,
};

const TITLE_LIMIT: Record<PublishPlatform, number> = { youtube: 100, tiktok: 150, reels: 150, linkedin: 80 };
const EMPTY_COPY: PlatformCopy = { title: '', description: '', hashtags: [], chapters: [] };

const parseHashtags = (text: string): string[] =>
  text
    .split(/[\s,]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`));

interface ChapterRow {
  stamp: string;
  title: string;
}

const rowsOf = (chapters: PublishChapter[]): ChapterRow[] =>
  chapters.map((chapter) => ({ stamp: chapterStamp(chapter.atMs), title: chapter.title }));

const chaptersOf = (rows: ChapterRow[]): PublishChapter[] =>
  rows.flatMap((row) => {
    const atMs = parseStamp(row.stamp);
    return atMs !== null && row.title.trim() ? [{ atMs, title: row.title.trim() }] : [];
  });

/** Same layout the server builds for YouTube: text, chapters, hashtags. */
export function composeDescription(platform: PublishPlatform, copy: PlatformCopy): string {
  const chapters =
    platform === 'youtube' ? copy.chapters.map((chapter) => `${chapterStamp(chapter.atMs)} ${chapter.title}`).join('\n') : '';
  return [copy.description, chapters, copy.hashtags.join(' ')].filter(Boolean).join('\n\n');
}

function PlatformEditor({
  platform,
  copy,
  onChange,
  onGenerate,
  generating,
  onDone,
  disabled,
}: {
  platform: PublishPlatform;
  copy: PlatformCopy;
  onChange: (copy: PlatformCopy) => void;
  onGenerate: () => void;
  generating: boolean;
  onDone: (message: string) => void;
  disabled: boolean;
}) {
  const [hashtags, setHashtags] = useState(copy.hashtags.join(' '));
  const [rows, setRows] = useState<ChapterRow[]>(() => rowsOf(copy.chapters));
  const hashtagsJson = JSON.stringify(copy.hashtags);
  const chaptersJson = JSON.stringify(copy.chapters);

  useEffect(() => {
    setHashtags((text) => (JSON.stringify(parseHashtags(text)) === hashtagsJson ? text : (JSON.parse(hashtagsJson) as string[]).join(' ')));
  }, [hashtagsJson]);
  useEffect(() => {
    setRows((current) =>
      JSON.stringify(chaptersOf(current)) === chaptersJson ? current : rowsOf(JSON.parse(chaptersJson) as PublishChapter[]),
    );
  }, [chaptersJson]);

  const set = (patch: Partial<PlatformCopy>) => onChange({ ...copy, ...patch });
  const setChapterRows = (next: ChapterRow[]) => {
    setRows(next);
    set({ chapters: chaptersOf(next) });
  };
  const copy_ = async (text: string) => onDone((await copyText(text)) ? COPY.copied : COPY.copyFailed);
  const description = composeDescription(platform, copy);

  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        <Button
          iconStart={<HiOutlineSparkles />}
          loading={generating}
          loadingLabel={COPY.generating}
          disabled={disabled}
          onClick={onGenerate}
        >
          {COPY.generate(PLATFORM_LABEL[platform])}
        </Button>
      </div>
      <p className={styles.muted}>{COPY.hint}</p>
      <div className={styles.rowEnd}>
        <div className={styles.grow}>
          <Input
            label={COPY.title}
            value={copy.title}
            maxLength={200}
            hint={COPY.titleCount(copy.title.length, TITLE_LIMIT[platform])}
            disabled={disabled}
            onChange={(event) => set({ title: event.target.value })}
          />
        </div>
        <IconButton aria-label={COPY.copyTitle} icon={<HiOutlineClipboardDocument />} onClick={() => void copy_(copy.title)} />
      </div>
      <Textarea
        label={COPY.description}
        value={copy.description}
        rows={6}
        maxLength={5000}
        disabled={disabled}
        onChange={(event) => set({ description: event.target.value })}
      />
      <Input
        label={COPY.hashtags}
        hint={COPY.hashtagsHint}
        value={hashtags}
        disabled={disabled}
        onChange={(event) => {
          setHashtags(event.target.value);
          set({ hashtags: parseHashtags(event.target.value).slice(0, 30) });
        }}
      />

      {platform === 'youtube' && (
        <fieldset className={styles.group}>
          <legend className={styles.groupLegend}>{COPY.chapters}</legend>
          <p className={styles.muted}>{COPY.chaptersHint}</p>
          <ul className={styles.chapters}>
            {rows.map((row, index) => (
              <li key={index} className={styles.chapter}>
                <Input
                  label={COPY.at}
                  value={row.stamp}
                  disabled={disabled}
                  error={parseStamp(row.stamp) === null ? '—' : undefined}
                  onChange={(event) =>
                    setChapterRows(rows.map((entry, at) => (at === index ? { ...entry, stamp: event.target.value } : entry)))
                  }
                />
                <Input
                  label={COPY.chapterTitle}
                  value={row.title}
                  maxLength={100}
                  disabled={disabled}
                  onChange={(event) =>
                    setChapterRows(rows.map((entry, at) => (at === index ? { ...entry, title: event.target.value } : entry)))
                  }
                />
                <IconButton
                  aria-label={COPY.removeChapter}
                  icon={<HiXMark />}
                  disabled={disabled}
                  onClick={() => setChapterRows(rows.filter((_, at) => at !== index))}
                />
              </li>
            ))}
          </ul>
          <div className={styles.row}>
            <Button
              size="sm"
              variant="secondary"
              iconStart={<HiPlus />}
              disabled={disabled}
              onClick={() => {
                const lastMs = copy.chapters[copy.chapters.length - 1]?.atMs;
                const atMs = lastMs === undefined ? 0 : lastMs + 30_000;
                setChapterRows([...rows, { stamp: chapterStamp(atMs), title: COPY.newChapter }]);
              }}
            >
              {COPY.addChapter}
            </Button>
          </div>
        </fieldset>
      )}

      <div className={styles.row}>
        <Button size="sm" variant="secondary" iconStart={<HiOutlineClipboardDocument />} onClick={() => void copy_(description)}>
          {COPY.copyDescription}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          iconStart={<HiOutlineClipboardDocument />}
          onClick={() => void copy_(copy.hashtags.join(' '))}
        >
          {COPY.copyHashtags}
        </Button>
      </div>
    </div>
  );
}

/** Title, description, hashtags and chapters for each platform, written by the model and editable. */
export function VideoPublishView({
  video,
  onEdit,
  onGenerate,
  generatingPlatform,
  onDone,
  disabled,
}: {
  video: VideoDetail;
  onEdit: (patch: VideoDraftPatch) => void;
  onGenerate: (platform: PublishPlatform) => void;
  generatingPlatform: PublishPlatform | null;
  onDone: (message: string) => void;
  disabled: boolean;
}) {
  const [platform, setPlatform] = useState<PublishPlatform>('youtube');
  return (
    <div className={styles.card}>
      <Tabs
        label={COPY.platforms}
        value={platform}
        onChange={(id) => setPlatform(id as PublishPlatform)}
        items={PUBLISH_PLATFORMS.map((id) => ({
          id,
          label: PLATFORM_LABEL[id],
          content: (
            <PlatformEditor
              platform={id}
              copy={video.publish[id] ?? EMPTY_COPY}
              onChange={(copy) => onEdit({ publish: { ...video.publish, [id]: copy } })}
              onGenerate={() => onGenerate(id)}
              generating={generatingPlatform === id}
              onDone={onDone}
              disabled={disabled || (generatingPlatform !== null && generatingPlatform !== id)}
            />
          ),
        }))}
      />
    </div>
  );
}
