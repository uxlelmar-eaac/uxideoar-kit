'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { HiArrowRight, HiOutlinePlus } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import type { RenderJob, RenderJobStatus } from '../api/render-jobs.api';
import type { AgentMessage, StudioProject } from '../api/studio-projects.api';
import type { StagesProgress } from '../api/styles.api';
import { getStudioSection, type StudioSection, type StudioSectionId } from '../lib/studioSections';
import StageNav from './StageNav';
import StudioChat, { type ChatSceneReference } from './StudioChat';
import StudioJobCard from './StudioJobCard';
import styles from '../styles/StudioProject.module.css';

interface LiveProgress {
  status: RenderJobStatus;
  progress: number;
  stage: string;
}

const COPY = {
  newVideo: 'Nuevo video',
  draftTitle: 'Video nuevo',
  generate: 'Generar video',
  next: 'Siguiente',
  preview: 'Vista previa',
  previewEmpty: 'Aquí aparece el video cuando empiece el render.',
  assistant: 'Asistente',
  chatPlaceholder: 'Pide un cambio: más corto, otra música, otra versión…',
  metaPlaceholder: 'Describe el estilo nuevo o pasa un ejemplo…',
  metaTitle: 'Crea tu estilo',
};

/**
 * Project page: numbered stages on the left, the open stage in the center with one
 * primary action, and the preview plus the assistant chat on the right.
 */
export default function StudioProjectView(props: {
  project: StudioProject | null;
  styleName: string;
  isMetaCard: boolean;
  progress: StagesProgress | null;
  sections: readonly StudioSection[];
  activeSectionId: StudioSectionId;
  onSelectSection: (id: StudioSectionId) => void;
  sectionBody: ReactNode;
  footerMessage: ReactNode;
  canSubmit: boolean;
  isBusy: boolean;
  submitLabel: string;
  onSubmit: () => void;
  nextSection: StudioSection | null;
  jobId: string | null;
  job: RenderJob | undefined;
  isWorking: boolean;
  liveProgress: LiveProgress | null;
  onJobRetried: (jobId: string) => void;
  messages: AgentMessage[];
  agentBusy: boolean;
  onAgentSend: (content: string) => Promise<void>;
  chatReference: ChatSceneReference | null;
  onClearChatReference: () => void;
}) {
  const active = getStudioSection(props.activeSectionId);
  const title = props.project?.title ?? props.styleName ?? COPY.draftTitle;
  const chat = (
    <StudioChat
      busy={props.agentBusy}
      messages={props.messages}
      onClearReference={props.onClearChatReference}
      onSend={props.onAgentSend}
      placeholder={props.isMetaCard ? COPY.metaPlaceholder : COPY.chatPlaceholder}
      reference={props.chatReference}
    />
  );

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}>{props.styleName}</p>
          <h1 className={styles.title}>{props.isMetaCard ? COPY.metaTitle : title}</h1>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link href="/app/studio/nuevo">
            <HiOutlinePlus aria-hidden /> {COPY.newVideo}
          </Link>
        </Button>
      </header>

      {props.isMetaCard ? (
        <div className={styles.metaChat}>{chat}</div>
      ) : (
        <div className={styles.columns}>
          <StageNav
            activeId={props.activeSectionId}
            onSelect={props.onSelectSection}
            progress={props.progress}
            sections={props.sections}
          />

          <div className={styles.center} role="region" aria-label={`Etapa abierta: ${active.label}`}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>{active.label}</h2>
              <p className={styles.sectionHint}>{active.hint}</p>
            </div>
            <div className={styles.sectionBody}>{props.sectionBody}</div>
            <div className={styles.actionBar}>
              <div className={styles.actionStatus} aria-live="polite">
                {props.isBusy ? props.submitLabel : props.footerMessage}
              </div>
              {props.nextSection && (
                <Button
                  variant="secondary"
                  onClick={() => props.nextSection && props.onSelectSection(props.nextSection.id)}
                >
                  {`${COPY.next}: ${props.nextSection.label}`} <HiArrowRight aria-hidden />
                </Button>
              )}
              <Button
                variant="primary"
                disabled={!props.canSubmit}
                loading={props.isBusy}
                loadingLabel={props.submitLabel}
                onClick={props.onSubmit}
              >
                {COPY.generate}
              </Button>
            </div>
          </div>

          <aside className={styles.side} aria-label={COPY.preview}>
            <div className={styles.sideBlock}>
              <p className={styles.sideTitle}>{COPY.preview}</p>
              {props.jobId ? (
                <StudioJobCard
                  agentBusy={props.agentBusy}
                  isWorking={props.isWorking}
                  job={props.job}
                  jobId={props.jobId}
                  liveProgress={props.liveProgress}
                  onChangeRequest={props.onAgentSend}
                  onRetried={props.onJobRetried}
                  progress={props.progress}
                />
              ) : (
                <p className={styles.sideEmpty}>{COPY.previewEmpty}</p>
              )}
            </div>
            <div className={styles.sideBlock}>
              <p className={styles.sideTitle}>{COPY.assistant}</p>
              {chat}
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
