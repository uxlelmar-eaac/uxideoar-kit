'use client';

import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Checkbox, Input } from '@/common/ui';
import {
  addResearchSource,
  deleteResearchSource,
  getResearch,
  setSourceIncluded,
  uploadResearchFile,
} from '@/modules/research/api/research.api';
import { ensureSourcesResearch } from '../api/creative.api';
import { useProjectCreative } from '../hooks/useCreative';
import { SOURCE_FILE_ACCEPT, sourceFileProblem } from '../lib/sourceFiles';
import styles from '../styles/Creative.module.css';

const COPY = {
  title: 'Fuentes propias',
  hint: 'Sube PDFs o textos, o pega enlaces y notas. El guion se basa en las fuentes marcadas y las cita con [1], [2]…',
  start: 'Agregar fuentes propias',
  input: 'Enlace o nota',
  placeholder: 'https://… o un párrafo con tus datos',
  add: 'Agregar',
  upload: 'Subir archivo',
  use: 'Usar como fuente',
  cited: (n: number) => `Fuente [${n}]`,
  remove: 'Quitar',
  failed: 'Falló',
  pending: 'Leyendo…',
  empty: 'Sin fuentes todavía.',
};

/** Own sources of a studio project, kept in its research and cited by the script. */
export default function OwnSourcesPanel({ projectId }: { projectId: string | null }) {
  const client = useQueryClient();
  const creative = useProjectCreative(projectId);
  const researchId = creative.data?.researchId ?? null;
  const research = useQuery({
    queryKey: ['research', researchId],
    queryFn: () => getResearch(researchId as string),
    enabled: Boolean(researchId),
    refetchInterval: (query) => (query.state.data?.sources.some((source) => source.status === 'PENDING') ? 3000 : false),
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (action: (id: string) => Promise<unknown>) => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    try {
      const id = researchId ?? (await ensureSourcesResearch(projectId)).researchId;
      await action(id);
      await creative.refetch();
      await client.invalidateQueries({ queryKey: ['research', id] });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const problem = sourceFileProblem(file);
    if (problem) return setError(problem);
    void run((id) => uploadResearchFile(id, file));
  };

  const included = (research.data?.sources ?? []).filter((source) => source.status === 'READY' && source.included);
  return (
    <section className={styles.panel} aria-labelledby="own-sources">
      <h3 id="own-sources" className={styles.title}>
        {COPY.title}
      </h3>
      <p className={styles.muted}>{COPY.hint}</p>
      <div className={styles.row}>
        <Input
          label={COPY.input}
          placeholder={COPY.placeholder}
          value={input}
          maxLength={4000}
          onChange={(event) => setInput(event.target.value)}
        />
        <Button
          size="sm"
          disabled={!projectId || busy || input.trim().length < 3}
          loading={busy}
          onClick={() => void run((id) => addResearchSource(id, input.trim())).then(() => setInput(''))}
        >
          {COPY.add}
        </Button>
        <Button size="sm" variant="secondary" disabled={!projectId || busy} onClick={() => fileRef.current?.click()}>
          {COPY.upload}
        </Button>
        <input
          ref={fileRef}
          hidden
          type="file"
          accept={SOURCE_FILE_ACCEPT}
          aria-label={COPY.upload}
          onChange={(event) => {
            onFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      {error && (
        <p className={styles.muted} role="alert">
          {error}
        </p>
      )}
      {researchId && research.data?.sources.length === 0 && <p className={styles.muted}>{COPY.empty}</p>}
      <ul className={styles.list}>
        {(research.data?.sources ?? []).map((source) => (
          <li key={source.id} className={styles.item}>
            <span>
              <strong>{source.title || source.url}</strong>{' '}
              <span className={styles.muted}>
                {source.status === 'FAILED' ? `${COPY.failed}: ${source.error ?? ''}` : source.status === 'PENDING' ? COPY.pending : ''}
              </span>
            </span>
            <span className={styles.row}>
              {source.status === 'READY' && researchId && (
                <Checkbox
                  label={source.included ? COPY.cited(included.indexOf(source) + 1) : COPY.use}
                  checked={source.included}
                  onChange={(event) => void run((id) => setSourceIncluded(id, source.id, event.target.checked))}
                />
              )}
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run((id) => deleteResearchSource(id, source.id))}>
                {COPY.remove}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
