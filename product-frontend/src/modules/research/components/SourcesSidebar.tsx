'use client';

import React, { useRef, useState } from 'react';
import {
  HiArrowPath,
  HiOutlineDocumentText,
  HiOutlineGlobeAlt,
  HiOutlineMagnifyingGlass,
  HiOutlinePencil,
  HiOutlinePlayCircle,
  HiOutlineTrash,
  HiOutlineArrowUpTray,
} from 'react-icons/hi2';
import {
  ActionRow,
  BoxedList,
  Button,
  IconButton,
  Spinner,
  StatusPage,
  Switch,
  Textarea,
  useToast,
} from '@/common/ui';
import type { ResearchDetail, ResearchSource, ResearchSourceKind } from '../api/research.api';
import { useResearchActions } from '../hooks/useResearch';
import { countLabel, sourceSubtitle } from '../lib/researchLabels';
import styles from '../styles/ResearchWorkspace.module.css';
import { SourceSearchPopover } from './SourceSearchPopover';

const COPY = {
  inputLabel: 'Agregar fuente',
  inputPlaceholder: 'Pega un enlace, un video de YouTube o escribe una nota',
  add: 'Agregar',
  upload: 'Subir archivo',
  sources: 'Fuentes',
  include: (title: string) => `Usar «${title}» en el brief`,
  retry: 'Leer de nuevo',
  remove: 'Quitar fuente',
  removed: 'Fuente quitada',
  undo: 'Deshacer',
  emptyTitle: 'Sin fuentes todavía',
  emptyDescription: 'Agrega las tuyas o pulsa Investigar: el taller buscará en la web por ti.',
};

const KIND_ICON: Record<ResearchSourceKind, React.ReactNode> = {
  URL: <HiOutlineGlobeAlt size={20} />,
  SEARCH: <HiOutlineMagnifyingGlass size={20} />,
  YOUTUBE: <HiOutlinePlayCircle size={20} />,
  FILE: <HiOutlineDocumentText size={20} />,
  NOTE: <HiOutlinePencil size={20} />,
};

const ACCEPTED_FILES = '.pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown';

export interface SourcesSidebarProps {
  research: ResearchDetail;
  selectedSourceId: string | null;
  onSelectSource: (sourceId: string) => void;
  searchOpen: boolean;
  onSearchOpenChange: (open: boolean) => void;
}

function SourceRow({
  source,
  selected,
  onSelect,
  onToggle,
  onRetry,
  onRemove,
  retrying,
}: {
  source: ResearchSource;
  selected: boolean;
  onSelect: () => void;
  onToggle: (included: boolean) => void;
  onRetry: () => void;
  onRemove: () => void;
  retrying: boolean;
}) {
  const failed = source.status === 'FAILED';
  return (
    <ActionRow
      selected={selected}
      onActivate={onSelect}
      prefix={source.status === 'PENDING' ? <Spinner size="sm" /> : KIND_ICON[source.kind]}
      title={source.title}
      subtitle={<span className={failed ? styles.failed : undefined}>{sourceSubtitle(source)}</span>}
      className={source.included ? undefined : styles.excluded}
      suffix={
        <>
          {failed && source.url && (
            <IconButton size="sm" aria-label={COPY.retry} icon={retrying ? <Spinner size="sm" /> : <HiArrowPath />} onClick={onRetry} />
          )}
          <IconButton size="sm" aria-label={COPY.remove} icon={<HiOutlineTrash />} onClick={onRemove} />
          <Switch
            className={styles.toggle}
            label={<span className={styles.visuallyHidden}>{COPY.include(source.title)}</span>}
            checked={source.included}
            disabled={failed}
            onChange={(event) => onToggle(event.target.checked)}
          />
        </>
      }
    />
  );
}

/** Left pane of the workshop: one box to add anything, the search popover and the source list. */
export function SourcesSidebar({
  research,
  selectedSourceId,
  onSelectSource,
  searchOpen,
  onSearchOpenChange,
}: SourcesSidebarProps) {
  const actions = useResearchActions(research.id);
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  const fail = (error: Error) => toast.show({ message: error.message });

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const value = input.trim();
    if (!value) return;
    actions.addSource.mutate(value, { onSuccess: () => setInput(''), onError: fail });
  };

  const remove = (source: ResearchSource) => {
    setHidden((current) => new Set(current).add(source.id));
    const unhide = () =>
      setHidden((current) => {
        const next = new Set(current);
        next.delete(source.id);
        return next;
      });
    toast.show({
      message: COPY.removed,
      actionLabel: COPY.undo,
      onAction: unhide,
      onDismiss: () => actions.removeSource.mutate(source.id, { onError: fail, onSettled: unhide }),
    });
  };

  const visible = research.sources.filter((source) => !hidden.has(source.id));
  const included = visible.filter((source) => source.included).length;

  return (
    <div className={styles.sidebar}>
      <form className={styles.addBox} onSubmit={submit}>
        <Textarea
          label={COPY.inputLabel}
          hideLabel
          autoGrow
          maxRows={8}
          className={styles.addInput}
          rows={2}
          value={input}
          placeholder={COPY.inputPlaceholder}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
              event.preventDefault();
              submit();
            }
          }}
        />
        <div className={styles.addActions}>
          <SourceSearchPopover
            research={research}
            open={searchOpen}
            onOpenChange={onSearchOpenChange}
            onError={fail}
          />
          <Button
            variant="ghost"
            size="sm"
            iconStart={<HiOutlineArrowUpTray />}
            loading={actions.uploadFile.isPending}
            onClick={() => fileInput.current?.click()}
          >
            {COPY.upload}
          </Button>
          <Button type="submit" size="sm" variant="secondary" loading={actions.addSource.isPending} disabled={!input.trim()}>
            {COPY.add}
          </Button>
        </div>
        <input
          ref={fileInput}
          type="file"
          hidden
          accept={ACCEPTED_FILES}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) actions.uploadFile.mutate(file, { onSuccess: (source) => onSelectSource(source.id), onError: fail });
          }}
        />
      </form>

      {visible.length === 0 ? (
        <StatusPage compact icon={<HiOutlineDocumentText />} title={COPY.emptyTitle} description={COPY.emptyDescription} />
      ) : (
        <BoxedList title={COPY.sources} description={`${countLabel(included, 'en uso', 'en uso')} de ${visible.length}`}>
          {visible.map((source) => (
            <SourceRow
              key={source.id}
              source={source}
              selected={source.id === selectedSourceId}
              onSelect={() => onSelectSource(source.id)}
              onToggle={(value) => actions.setIncluded.mutate({ sourceId: source.id, included: value }, { onError: fail })}
              onRetry={() => actions.refetchSource.mutate(source.id, { onError: fail })}
              retrying={actions.refetchSource.isPending && actions.refetchSource.variables === source.id}
              onRemove={() => remove(source)}
            />
          ))}
        </BoxedList>
      )}
    </div>
  );
}
