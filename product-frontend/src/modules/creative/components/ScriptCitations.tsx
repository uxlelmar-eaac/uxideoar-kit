'use client';

import { useQuery } from '@tanstack/react-query';
import { getResearch } from '@/modules/research/api/research.api';
import { useProjectCreative } from '../hooks/useCreative';
import { citedNumbers } from '../lib/creativeChoices';
import styles from '../styles/Creative.module.css';

/** The backend numbers the first five included sources, oldest first. */
const MAX_CITED_SOURCES = 5;

const COPY = {
  title: 'Fuentes citadas',
  hint: 'Las marcas [n] quedan en el guion para que revises de dónde sale cada dato; no se narran ni salen en el video.',
  missing: 'fuente que ya no está marcada',
};

/** Under the script: what each `[n]` mark points to. Nothing without marks. */
export default function ScriptCitations({ projectId, scriptText }: { projectId: string | null; scriptText: string }) {
  const creative = useProjectCreative(projectId);
  const researchId = creative.data?.researchId ?? null;
  const numbers = citedNumbers(scriptText);
  const research = useQuery({
    queryKey: ['research', researchId],
    queryFn: () => getResearch(researchId as string),
    enabled: Boolean(researchId) && numbers.length > 0,
  });
  if (numbers.length === 0 || !research.data) return null;
  const sources = research.data.sources
    .filter((source) => source.status === 'READY' && source.included)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, MAX_CITED_SOURCES);
  return (
    <section className={styles.panel} aria-labelledby="script-citations">
      <h3 id="script-citations" className={styles.title}>
        {COPY.title}
      </h3>
      <p className={styles.muted}>{COPY.hint}</p>
      <ol className={styles.list}>
        {numbers.map((number) => {
          const source = sources[number - 1];
          return (
            <li key={number} className={styles.item}>
              <span>
                <strong>{`[${number}]`}</strong> {source ? source.title || source.url : COPY.missing}
              </span>
              {source?.url && (
                <a href={source.url} target="_blank" rel="noreferrer noopener" className={styles.muted}>
                  {source.url}
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
