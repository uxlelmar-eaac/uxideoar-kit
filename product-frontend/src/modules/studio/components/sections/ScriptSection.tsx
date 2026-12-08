import { useEffect, useState } from 'react';
import type { ScriptDraftTone } from '../../api/render-jobs.api';
import { Button, Select, Textarea } from '@/common/ui';
import AngleStyleBar from '../AngleStyleBar';
import styles from '../../styles/StudioSettings.module.css';
import projectStyles from '../../styles/StudioProject.module.css';
import LinkedScriptCard, { useProjectScript } from './LinkedScriptCard';
import type { StudioSectionProps } from './studioSectionTypes';

export const MAX_SCRIPT_LENGTH = 20_000;

const COPY = {
  script: 'Guion',
  quickDraft: 'Borrador rápido',
  quickDraftLinked: 'Texto de este video (copia del taller)',
  draftLegend: 'Borrador con IA',
  tone: 'Tono',
  didactic: 'Didáctico',
  close: 'Cercano',
  direct: 'Directo',
  duration: 'Duración',
  writing: 'Escribiendo…',
  generateScript: 'Generar guion',
  splitHint: 'El guion está repartido en escenas. Edítalo en la etapa Escenas.',
  backToFullScript: 'Volver a guion completo',
  linkedHint: 'Los cambios hechos aquí solo afectan a este video; el taller conserva su versión.',
};

/**
 * Guion: the workshop script that narrates the video, and below it the quick
 * draft (tone, length, angles and the plain text) that the composer and the
 * agent also write to.
 */
/** Common lengths, from a 10 s promo, plus the template's (a 5 min class, a 2 min tutorial). */
const durationOptions = (current: number) =>
  [...new Set([10, 15, 30, 45, 60, 90, 120, 300, current])]
    .sort((a, b) => a - b)
    .map(seconds => ({ value: String(seconds), label: seconds < 120 ? `${seconds} s` : `${seconds / 60} min` }));

export default function ScriptSection(props: StudioSectionProps) {
  const { scenes, scriptText } = props;
  const { scriptId } = useProjectScript(props.projectId);
  const [open, setOpen] = useState(!scriptId);
  useEffect(() => setOpen(!scriptId), [scriptId]);

  const applyNarration = (narration: string) => {
    if (scenes !== null) props.onMergeScenes();
    props.onScriptChange(narration);
  };

  return (
    <>
      <LinkedScriptCard projectId={props.projectId} onScriptLinked={applyNarration} />

      <details
        className={projectStyles.quickDraft}
        open={open}
        onToggle={event => setOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>{scriptId ? COPY.quickDraftLinked : COPY.quickDraft}</summary>
        <div className={projectStyles.quickDraftBody}>
          {scriptId && <p className={styles.hint}>{COPY.linkedHint}</p>}
          <fieldset className={styles.draftBox}>
            <legend className={styles.label}>{COPY.draftLegend}</legend>
            <div className={styles.draftRow}>
              <Select
                label={COPY.tone}
                id="tone"
                onChange={event => props.onToneChange(event.target.value as ScriptDraftTone)}
                value={props.tone}
                options={[
                  { value: 'didactico', label: COPY.didactic },
                  { value: 'cercano', label: COPY.close },
                  { value: 'directo', label: COPY.direct },
                ]}
              />
              <Select
                label={COPY.duration}
                id="duration"
                onChange={event => props.onDurationChangeSeconds(Number(event.target.value))}
                value={String(props.durationSeconds)}
                options={durationOptions(props.durationSeconds)}
              />
              <Button
                variant="secondary"
                disabled={!props.canDraft}
                loading={props.draftPending}
                loadingLabel={COPY.writing}
                onClick={props.onDraft}
              >
                {COPY.generateScript}
              </Button>
            </div>
            <AngleStyleBar
              canAsk={props.canDraft}
              onPick={props.onAnglePick}
              onRestore={props.onStyleRestore}
              request={props.angleRequest}
              style={props.studioStyle}
            />
            {props.draftMeta && (
              <p className={styles.hint}>
                {`Guion de ${props.draftMeta.wordCount} palabras · unos ${props.draftMeta.estimatedSeconds} s de narración.`}
              </p>
            )}
          </fieldset>

          {scenes === null ? (
            <>
              <Textarea
                label={COPY.script}
                className={styles.textarea}
                id="script"
                maxLength={MAX_SCRIPT_LENGTH}
                onChange={event => props.onScriptChange(event.target.value)}
                value={scriptText}
              />
              <p className={styles.hint}>{`${scriptText.trim().length} / ${MAX_SCRIPT_LENGTH} caracteres`}</p>
            </>
          ) : (
            <div className={styles.sceneHead}>
              <p className={styles.hint}>{COPY.splitHint}</p>
              <Button variant="secondary" size="sm" onClick={props.onMergeScenes}>
                {COPY.backToFullScript}
              </Button>
            </div>
          )}
        </div>
      </details>
    </>
  );
}
