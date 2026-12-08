'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import React, { useState } from 'react';
import { HiOutlineMagnifyingGlass } from 'react-icons/hi2';
import { Button, Checkbox, Input, Popover, Select } from '@/common/ui';
import { searchForResearch, type ResearchDetail, type SearchEngineId, type SearchHit } from '../api/research.api';
import { useResearchActions, useSearchEngines } from '../hooks/useResearch';
import { HIT_ORIGIN_LABEL, SEARCH_ENGINE_LABEL, hostOf } from '../lib/researchLabels';
import styles from '../styles/ResearchWorkspace.module.css';

const COPY = {
  trigger: 'Buscar en la web',
  query: 'Buscar',
  engine: 'Motor',
  search: 'Buscar',
  searching: 'Buscando…',
  add: (count: number) => (count === 1 ? 'Agregar 1 resultado' : `Agregar ${count} resultados`),
  noHits: 'Sin resultados. Prueba con otras palabras.',
  alreadyAdded: 'Ya está en tus fuentes',
  tavilyHint: 'Conecta Tavily en IA para búsquedas más completas.',
  connect: 'Conectar',
};

const AI_SETTINGS_HREF = '/app/ai';

export interface SourceSearchPopoverProps {
  research: ResearchDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onError: (error: Error) => void;
}

/** Web search inside a popover: pick an engine, tick results, add them as sources. */
export function SourceSearchPopover({ research, open, onOpenChange, onError }: SourceSearchPopoverProps) {
  const engines = useSearchEngines();
  const actions = useResearchActions(research.id);
  const [query, setQuery] = useState(research.question);
  const [engine, setEngine] = useState<SearchEngineId | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const search = useMutation({
    mutationFn: (input: { query: string; engine?: SearchEngineId }) => searchForResearch(research.id, input),
    onSuccess: () => setPicked(new Set()),
    onError,
  });

  const options = engines.data ?? [];
  const chosenEngine = engine ?? options.find((option) => option.isDefault)?.id ?? 'local';
  const tavilyMissing = options.some((option) => option.id === 'tavily' && !option.available);
  const existing = new Set(research.sources.map((source) => source.url).filter(Boolean));
  const hits = search.data?.hits ?? [];

  const toggle = (url: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });

  const addPicked = (close: () => void) => {
    const chosen: SearchHit[] = hits.filter((hit) => picked.has(hit.url));
    actions.addHits.mutate(chosen, { onSuccess: close, onError });
  };

  return (
    <Popover
      open={open}
      onOpenChange={onOpenChange}
      align="start"
      trigger={
        <>
          <HiOutlineMagnifyingGlass aria-hidden="true" /> {COPY.trigger}
        </>
      }
      panelClassName={styles.searchPanel}
    >
      {(close) => (
        <div className={styles.searchBody}>
          <form
            className={styles.searchForm}
            onSubmit={(event) => {
              event.preventDefault();
              if (query.trim()) search.mutate({ query: query.trim(), engine: chosenEngine });
            }}
          >
            <Input
              label={COPY.query}
              hideLabel
              value={query}
              maxLength={400}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button type="submit" size="sm" loading={search.isPending} loadingLabel={COPY.searching}>
              {COPY.search}
            </Button>
          </form>
          <Select
            label={COPY.engine}
            value={chosenEngine}
            onChange={(event) => setEngine(event.target.value as SearchEngineId)}
            options={options.map((option) => ({
              value: option.id,
              label: `${SEARCH_ENGINE_LABEL[option.id]} — ${option.backends.join(', ')}`,
              disabled: !option.available,
            }))}
          />
          {tavilyMissing && (
            <p className={styles.searchHint}>
              {COPY.tavilyHint} <Link href={AI_SETTINGS_HREF}>{COPY.connect}</Link>
            </p>
          )}
          {search.isSuccess && hits.length === 0 && <p className={styles.searchHint}>{COPY.noHits}</p>}
          {hits.length > 0 && (
            <ul className={styles.hits}>
              {hits.map((hit) => {
                const added = existing.has(hit.url);
                return (
                  <li key={hit.url} className={styles.hit} data-disabled={added || undefined}>
                    <Checkbox
                      checked={added || picked.has(hit.url)}
                      disabled={added}
                      onChange={() => toggle(hit.url)}
                      label={hit.title}
                      description={
                        <>
                          <span className={styles.hitMeta}>
                            {HIT_ORIGIN_LABEL[hit.origin]} · {hostOf(hit.url)}
                            {added ? ` · ${COPY.alreadyAdded}` : ''}
                          </span>
                          {hit.snippet && <span className={styles.hitSnippet}>{hit.snippet}</span>}
                        </>
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {picked.size > 0 && (
            <Button fullWidth loading={actions.addHits.isPending} onClick={() => addPicked(close)}>
              {COPY.add(picked.size)}
            </Button>
          )}
        </div>
      )}
    </Popover>
  );
}
