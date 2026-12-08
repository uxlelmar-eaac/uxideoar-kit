'use client';

import StudioNotice, { type StudioComposerNotice } from './StudioNotice';
import { useRef, useState } from 'react';
import { HiArrowUp, HiPaperClip } from 'react-icons/hi2';
import { IconButton, Spinner, Textarea } from '@/common/ui';
import { countUrls } from '../lib/extract-urls';
import { attachComposerFile, COMPOSER_ATTACH_ACCEPT } from '../lib/attachComposerFile';
import type { VideoStyle } from '../lib/videoStyles';
import styles from '../styles/StudioComposer.module.css';

export const MAX_TOPIC_LENGTH = 8000;

/**
 * Topic composer: topic or links, attachments and (optionally) the submit arrow.
 * Voice, script and scenes live in their own project stages, not here.
 */
export default function PromptComposer({
  topic,
  onTopicChange,
  style,
  canSubmit,
  isBusy,
  submitLabel,
  errorMessage,
  notice = null,
  onSubmit,
  submitAriaLabel = 'Generar video',
  placeholder,
  showSubmit = true,
  projectId = null,
  onAudioAttached,
  onAttachError,
}: {
  topic: string;
  onTopicChange: (topic: string) => void;
  style: VideoStyle;
  canSubmit: boolean;
  isBusy: boolean;
  submitLabel: string;
  errorMessage: string | null;
  notice?: StudioComposerNotice | null;
  onSubmit: () => void;
  submitAriaLabel?: string;
  placeholder?: string;
  /** The project page has its own primary action, so it hides the arrow. */
  showSubmit?: boolean;
  projectId?: string | null;
  onAudioAttached?: (assetId: number) => void;
  onAttachError?: (message: string) => void;
}) {
  const [attaching, setAttaching] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const urlCount = countUrls(topic);

  const handleAttach = async (file: File) => {
    setAttaching(true);
    try {
      const result = await attachComposerFile(file, projectId ?? null);
      if (result.kind === 'text') {
        const prefix = topic.trim() ? `${topic.trim()}\n\n` : '';
        onTopicChange(
          `${prefix}[Adjunto: ${result.fileName}]\n${result.text}`.slice(0, MAX_TOPIC_LENGTH),
        );
      } else if (result.kind === 'pdf') {
        const prefix = topic.trim() ? `${topic.trim()}\n\n` : '';
        onTopicChange(`${prefix}[PDF adjunto: ${result.fileName}]`.slice(0, MAX_TOPIC_LENGTH));
      } else {
        onAudioAttached?.(result.asset.id);
      }
    } catch (error) {
      onAttachError?.(error instanceof Error ? error.message : 'No se pudo adjuntar.');
    } finally {
      setAttaching(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className={styles.composer}>
      <Textarea
        label="Tema"
        hideLabel
        className={styles.composerInput}
        id="studio-topic"
        maxLength={MAX_TOPIC_LENGTH}
        onChange={event => onTopicChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && canSubmit && showSubmit) {
            event.preventDefault();
            onSubmit();
          }
        }}
        placeholder={placeholder ?? `Tema o enlace(s) para ${style.name}…`}
        rows={6}
        value={topic}
      />

      {urlCount > 0 && (
        <p className={styles.urlHint} role="status">
          {urlCount === 1
            ? '1 enlace detectado — se investigará al generar'
            : `${urlCount} enlaces — lote: un proyecto por enlace (máx. 5)`}
        </p>
      )}

      <div className={styles.composerToolbar}>
        <input
          accept={COMPOSER_ATTACH_ACCEPT}
          className={styles.srOnly}
          disabled={isBusy || attaching}
          onChange={event => {
            const file = event.target.files?.[0];
            if (file) void handleAttach(file);
          }}
          ref={fileRef}
          type="file"
        />
        <IconButton
          aria-label="Adjuntar texto, PDF o audio"
          variant="secondary"
          disabled={isBusy || attaching}
          onClick={() => fileRef.current?.click()}
          icon={attaching ? <Spinner size="sm" /> : <HiPaperClip />}
        />

        {showSubmit && (
          <IconButton
            aria-label={submitAriaLabel}
            variant="primary"
            className={styles.composerSubmit}
            disabled={!canSubmit}
            onClick={onSubmit}
            icon={isBusy ? <Spinner size="sm" /> : <HiArrowUp />}
          />
        )}
      </div>

      {showSubmit && (
        <p className={styles.composerStatus} aria-live="polite">
          {isBusy ? submitLabel : null}
        </p>
      )}

      {notice?.kind === 'connect_ai' ? (
        <StudioNotice notice={notice} projectId={projectId} />
      ) : (
        errorMessage && <p className={styles.alert}>{errorMessage}</p>
      )}
      {notice && notice.kind !== 'connect_ai' && (
        <StudioNotice notice={notice} projectId={projectId} />
      )}

    </div>
  );
}
