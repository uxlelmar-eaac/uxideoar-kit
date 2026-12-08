import Link from 'next/link';
import { useRef, useState } from 'react';
import { HiArrowUpTray } from 'react-icons/hi2';
import { Button, Radio, Spinner } from '@/common/ui';
import { useLinkResearch, useResearchList } from '@/modules/research/hooks/useResearch';
import { useResearchLibrary } from '../../hooks/useResearchLibrary';
import { useProjectResearchId } from './LinkedResearchCard';
import {
  isResearchUpload,
  RESEARCH_UPLOAD_ACCEPT,
  type ResearchSource,
} from '../../lib/researchSource';
import styles from '../../styles/StudioProject.module.css';

const MAX_UPLOAD_BYTES = 1024 * 1024;
const WORKSHOP_HREF = '/app/studio/investigacion';
const PREVIEW_CHARS = 140;

const COPY = {
  legend: 'Fuente del guion',
  project: 'Investigación de este proyecto',
  projectHint: 'La que hace el estudio con tu tema y tus enlaces.',
  workshop: 'Del taller de investigación',
  workshopHint: 'Su brief y su ángulo elegido pasan a ser la investigación de este proyecto.',
  workshopNone: 'Aún no tienes investigaciones listas en el taller.',
  openWorkshop: 'Abrir el taller',
  linking: 'Vinculando…',
  previous: 'Investigaciones anteriores',
  loading: 'Buscando tus investigaciones…',
  none: 'Todavía no tienes investigaciones en otros proyectos.',
  upload: 'Subir investigación (.txt o .md)',
  uploadFailed: 'Sube un archivo .txt o .md de hasta 1 MB.',
};

const preview = (markdown: string): string => {
  const text = markdown.replace(/[#>*_`-]/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > PREVIEW_CHARS ? `${text.slice(0, PREVIEW_CHARS)}…` : text;
};

/** Investigación: the research the quick script draft relies on (this project's, another one or an uploaded file). */
export default function ResearchSourcePicker({
  projectId,
  value,
  onChange,
}: {
  projectId: string | null;
  value: ResearchSource;
  onChange: (source: ResearchSource) => void;
}) {
  const library = useResearchLibrary(projectId);
  const workshop = useResearchList();
  const link = useLinkResearch();
  const linkedResearchId = useProjectResearchId(projectId);
  const workshopItems = (workshop.data ?? []).filter(item => item.status === 'READY');
  const usesWorkshop = workshopItems.some(item => item.id === linkedResearchId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const items = library.data ?? [];

  const handleUpload = async (file: File) => {
    if (!isResearchUpload(file) || file.size > MAX_UPLOAD_BYTES) {
      setUploadError(COPY.uploadFailed);
      return;
    }
    setUploadError(null);
    onChange({ kind: 'upload', label: file.name, markdown: (await file.text()).trim() });
  };

  return (
    <fieldset className={styles.sourcePicker}>
      <legend className={styles.sourceLegend}>{COPY.legend}</legend>
      <Radio
        className={styles.sourceOption}
        checked={value.kind === 'project' && !usesWorkshop}
        name="research-source"
        onChange={() => onChange({ kind: 'project' })}
        label={COPY.project}
        description={COPY.projectHint}
      />

      {value.kind === 'upload' && (
        <Radio
          className={styles.sourceOption}
          checked
          name="research-source"
          readOnly
          label={value.label}
          description={preview(value.markdown)}
        />
      )}

      <p className={styles.sourceGroup}>{COPY.workshop}</p>
      {workshopItems.length === 0 ? (
        <p className={styles.sourceHint}>
          {COPY.workshopNone} <Link href={WORKSHOP_HREF}>{COPY.openWorkshop}</Link>
        </p>
      ) : (
        workshopItems.map(item => (
          <Radio
            key={item.id}
            className={styles.sourceOption}
            name="research-source"
            checked={value.kind === 'project' && linkedResearchId === item.id}
            disabled={!projectId || link.isPending}
            onChange={() => {
              if (!projectId) return;
              link.mutate(
                { researchId: item.id, projectId },
                { onSuccess: () => onChange({ kind: 'project' }) },
              );
            }}
            label={item.title}
            description={
              link.isPending && link.variables?.researchId === item.id ? COPY.linking : COPY.workshopHint
            }
          />
        ))
      )}
      {link.error && <p role="alert" className={styles.sourceHint}>{link.error.message}</p>}

      <p className={styles.sourceGroup}>{COPY.previous}</p>
      {library.isLoading ? (
        <p className={styles.sourceHint}>
          <Spinner size="sm" /> {COPY.loading}
        </p>
      ) : items.length === 0 ? (
        <p className={styles.sourceHint}>{COPY.none}</p>
      ) : (
        items.map(item => (
          <Radio
            className={styles.sourceOption}
            key={item.projectId}
            checked={value.kind === 'library' && value.projectId === item.projectId}
            name="research-source"
            onChange={() =>
              onChange({
                kind: 'library',
                projectId: item.projectId,
                label: item.projectTitle,
                markdown: item.markdown,
              })
            }
            label={item.projectTitle}
            description={preview(item.markdown)}
          />
        ))
      )}

      <input
        accept={RESEARCH_UPLOAD_ACCEPT}
        className={styles.srOnly}
        onChange={event => {
          const file = event.target.files?.[0];
          if (file) void handleUpload(file);
          event.target.value = '';
        }}
        ref={fileRef}
        type="file"
      />
      <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
        <HiArrowUpTray aria-hidden /> {COPY.upload}
      </Button>
      {uploadError && <p role="alert" className={styles.sourceHint}>{uploadError}</p>}
    </fieldset>
  );
}
