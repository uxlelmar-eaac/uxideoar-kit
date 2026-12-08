'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { HiArrowLeft } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import { batchStudioProjectsFromUrls, createStudioProject } from '../api/studio-projects.api';
import { deleteUserStyle } from '../api/styles.api';
import { FALLBACK_CARDS, styleCardToVideoStyle, useStyleCards } from '../hooks/useStyleCards';
import { studioProjectsQueryKey } from '../hooks/useStudioProjectsQuery';
import { studioProjectPath } from '../lib/hydrateStudioFromProject';
import { projectTitleFromBrief } from '../lib/projectTitle';
import { isUrlBatch } from '../lib/urlBatchTopics';
import { DEFAULT_FORMAT_ID, type VideoFormatId } from '../lib/videoFormats';
import { DEFAULT_STYLE_ID } from '../lib/videoStyles';
import { setProjectCreative, type VideoTemplate } from '@/modules/creative/api/creative.api';
import StartCreativeFields, { type StartCreativeChoice } from '@/modules/creative/components/StartCreativeFields';
import { isVideoFormatId } from '../lib/videoFormats';
import FormatRail from './FormatRail';
import PromptComposer from './PromptComposer';
import StylePicker from './StylePicker';
import styles from '../styles/StudioStart.module.css';

const META_STYLE_ID = 'nuevo-estilo';
const MIN_TOPIC_LENGTH = 3;

const COPY = {
  stepStyle: 'Paso 1 de 2',
  stepTopic: 'Paso 2 de 2',
  pickStyle: '¿Qué tipo de video quieres?',
  pickStyleHint: 'Cada estilo trae sus etapas: el estudio las recorre por ti y puedes corregir cualquiera.',
  topicTitle: '¿De qué quieres el video?',
  metaTitle: 'Describe tu estilo nuevo',
  metaPlaceholder: 'Cuéntale al asistente el video que quieres hacer, o pega un ejemplo…',
  back: 'Cambiar estilo',
  create: 'Crear video',
  creating: 'Creando el proyecto…',
  audioSaved: 'Guardé el audio en tu biblioteca: elígelo en la etapa Voz y música del proyecto.',
  createFailed: 'No se pudo crear el proyecto.',
};

/** Start of the studio: pick a style, then write the topic and pick a format. */
export default function StudioStartPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const cardsQuery = useStyleCards();
  const cards =
    Array.isArray(cardsQuery.data) && cardsQuery.data.length > 0 ? cardsQuery.data : FALLBACK_CARDS;
  const [step, setStep] = useState<'style' | 'topic'>('style');
  const [styleId, setStyleId] = useState<string>(DEFAULT_STYLE_ID);
  const [formatId, setFormatId] = useState<VideoFormatId>(DEFAULT_FORMAT_ID);
  const [topic, setTopic] = useState('');
  const [isCreating, setCreating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [creative, setCreative] = useState<StartCreativeChoice>({ vertical: null, templateId: null, presenterId: null });
  const onCreative = useCallback((next: StartCreativeChoice) => setCreative(next), []);
  const onTemplate = (template: VideoTemplate | null) => {
    if (template && isVideoFormatId(template.formatId)) setFormatId(template.formatId);
  };

  const card = cards.find(item => item.id === styleId) ?? cards[0];
  const isMetaCard = card?.id === META_STYLE_ID;
  const canCreate = !isCreating && topic.trim().length >= MIN_TOPIC_LENGTH;

  const pickStyle = (nextId: string) => {
    const next = cards.find(item => item.id === nextId);
    if (!next) return;
    setStyleId(next.id);
    setFormatId(next.defaults.preferredFormatId as VideoFormatId);
    setMessage(null);
    setStep('topic');
  };

  const create = async () => {
    if (!canCreate || !card) return;
    setCreating(true);
    setMessage(null);
    const content = topic.trim();
    try {
      if (!isMetaCard && isUrlBatch(content)) {
        const batch = await batchStudioProjectsFromUrls({ styleId: card.id, formatId, content });
        await queryClient.invalidateQueries({ queryKey: studioProjectsQueryKey });
        const firstId = batch.projects[0]?.projectId;
        router.push(firstId ? studioProjectPath(firstId) : '/app');
        return;
      }
      const project = await createStudioProject({
        styleId: card.id,
        title: projectTitleFromBrief(content) || card.title,
        formatId,
        brief: content,
      });
      // Best effort: the project exists either way; its niche can be set later.
      await Promise.resolve()
        .then(() => setProjectCreative(project.id, creative))
        .catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: studioProjectsQueryKey });
      router.push(`${studioProjectPath(project.id)}?auto=1`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : COPY.createFailed);
      setCreating(false);
    }
  };

  if (step === 'style' || !card) {
    return (
      <section className={styles.page}>
        <header className={styles.head}>
          <p className={styles.step}>{COPY.stepStyle}</p>
          <h1 className={styles.title}>{COPY.pickStyle}</h1>
          <p className={styles.hint}>{COPY.pickStyleHint}</p>
        </header>
        <StylePicker
          cards={cards}
          onDelete={async id => {
            await deleteUserStyle(id);
            await queryClient.invalidateQueries({ queryKey: ['styles', 'cards'] });
          }}
          onPick={pickStyle}
          styleId={styleId}
        />
      </section>
    );
  }

  return (
    <section className={styles.page}>
      <header className={styles.head}>
        <Button variant="ghost" size="sm" onClick={() => setStep('style')}>
          <HiArrowLeft aria-hidden /> {`${COPY.back} (${card.title})`}
        </Button>
        <p className={styles.step}>{COPY.stepTopic}</p>
        <h1 className={styles.title}>{isMetaCard ? COPY.metaTitle : COPY.topicTitle}</h1>
      </header>

      <div className={styles.topicLayout} data-has-formats={!isMetaCard}>
        <div className={styles.topicMain}>
          <PromptComposer
            canSubmit={canCreate}
            errorMessage={message}
            isBusy={isCreating}
            onAttachError={setMessage}
            onAudioAttached={() => setMessage(COPY.audioSaved)}
            onSubmit={() => void create()}
            onTopicChange={setTopic}
            placeholder={isMetaCard ? COPY.metaPlaceholder : undefined}
            showSubmit={false}
            style={styleCardToVideoStyle(card)}
            submitLabel={COPY.creating}
            topic={topic}
          />
          {!isMetaCard && <StartCreativeFields value={creative} onChange={onCreative} onTemplate={onTemplate} />}
          <div className={styles.actions}>
            <Button
              variant="primary"
              disabled={!canCreate}
              loading={isCreating}
              loadingLabel={COPY.creating}
              onClick={() => void create()}
            >
              {COPY.create}
            </Button>
          </div>
        </div>
        {!isMetaCard && <FormatRail formatId={formatId} onChange={setFormatId} />}
      </div>
    </section>
  );
}
