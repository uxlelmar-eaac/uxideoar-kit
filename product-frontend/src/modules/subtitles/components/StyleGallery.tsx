'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Banner, Button, SegmentedControl, Select, Skeleton } from '@/common/ui';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { useBrandKits } from '@/modules/video/hooks/useVideo';
import { classicSubtitleStyle } from '@/shared/subtitle-style';
import { deleteSubtitleStyle, type SubtitleStyleView } from '../api/subtitles.api';
import {
  isMigrationPending,
  MIGRATION_PENDING,
  subtitleKeys,
  useSubtitleActions,
  useSubtitleFonts,
  useSubtitleStyles,
} from '../hooks/useSubtitles';
import styles from '../styles/Subtitles.module.css';
import { StyleThumb } from './StyleThumb';

type Filter = 'all' | 'system' | 'mine';

const COPY = {
  filter: 'Mostrar',
  all: 'Todos',
  system: 'Del sistema',
  mine: 'Míos',
  archivedOn: 'Ver archivados',
  archivedOff: 'Ver activos',
  create: 'Nuevo estilo',
  fonts: 'Fuentes',
  edit: 'Editar',
  customize: 'Personalizar',
  noun: 'estilo de subtítulos',
  emptyPlace: 'No hay estilos en esta carpeta.',
  empty: 'No hay estilos con este filtro.',
  kitLabel: 'Kit de marca',
  kitDefault: 'Predeterminado del kit',
  kitDone: (kit: string) => `Ahora es el estilo de subtítulos del kit «${kit}».`,
  archive: 'Archivar',
  unarchive: 'Desarchivar',
  archived: 'Estilo archivado.',
  unarchived: 'Estilo de vuelta en la galería.',
  reset: 'Restablecer',
  resetDone: 'El estilo volvió al original del sistema.',
  duplicated: (name: string) => `Se creó una copia de «${name}».`,
  usage: (n: number) => (n === 1 ? 'En 1 video' : `En ${n} videos`),
  systemBadge: 'Sistema',
  edited: 'Editado',
  newName: 'Mi estilo',
};

/** Tab «Estilos» of `/app/subtitulos`: animated cards, filters, folders and actions. */
export function StyleGallery() {
  const router = useRouter();
  const [archived, setArchived] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [kitId, setKitId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const list = useSubtitleStyles(archived);
  const fonts = useSubtitleFonts();
  const kits = useBrandKits();
  const actions = useSubtitleActions();
  const mine = useMemo(
    () => (list.data ?? []).filter(style => style.kind === 'custom'),
    [list.data],
  );
  const library = useLibraryView('subtitle-styles', mine, subtitleKeys.styles(archived));
  const shownMine = new Set(library.visible.map(style => style.id));
  const userFonts = fonts.data?.user ?? [];
  const kit = kits.data?.find(candidate => candidate.id === kitId) ?? null;
  const fail = (error: Error) => setMessage(error.message);

  const visible = (list.data ?? []).filter(style => {
    if (style.kind === 'system') return filter !== 'mine';
    if (!shownMine.has(style.id)) return false;
    return filter !== 'system' || style.baseSystemKey !== null;
  });

  const create = () =>
    actions.create.mutate(
      { name: COPY.newName, style: classicSubtitleStyle() },
      { onError: fail, onSuccess: created => router.push(`/app/subtitulos/estilos/${created.id}`) },
    );

  const extrasOf = (style: SubtitleStyleView) => [
    {
      label: style.archived ? COPY.unarchive : COPY.archive,
      success: style.archived ? COPY.unarchived : COPY.archived,
      run: () =>
        actions.update.mutateAsync({ id: style.id, changes: { archived: !style.archived } }),
    },
    ...(style.baseSystemKey
      ? [
          {
            label: COPY.reset,
            success: COPY.resetDone,
            run: () => actions.reset.mutateAsync(style.id),
          },
        ]
      : []),
  ];

  if (isMigrationPending(list.error)) return <Banner tone="warning">{MIGRATION_PENDING}</Banner>;

  return (
    <div className={styles.page} style={{ padding: 0 }}>
      <div className={styles.toolbar}>
        <SegmentedControl
          label={COPY.filter}
          hideLabel
          size="sm"
          options={[
            { value: 'all', label: COPY.all },
            { value: 'system', label: COPY.system },
            { value: 'mine', label: COPY.mine },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <div className={styles.row}>
          <Select
            id="subtitle-gallery-kit"
            label={COPY.kitLabel}
            value={kitId}
            onChange={event => setKitId(event.target.value)}
            options={[
              { value: '', label: '—' },
              ...(kits.data ?? []).map(candidate => ({
                value: candidate.id,
                label: candidate.name,
              })),
            ]}
          />
          <Button size="sm" variant="ghost" onClick={() => setArchived(value => !value)}>
            {archived ? COPY.archivedOff : COPY.archivedOn}
          </Button>
          <Link href="/app/subtitulos/fuentes">{COPY.fonts}</Link>
          <Button size="sm" onClick={create} disabled={actions.create.isPending}>
            {COPY.create}
          </Button>
        </div>
      </div>
      {message && (
        <p className={styles.hint} role="status">
          {message}
        </p>
      )}
      {list.isError && <Banner tone="error">{list.error.message}</Banner>}
      {list.isLoading && <Skeleton variant="block" height="12rem" />}
      {filter !== 'system' && library.total > 0 && <LibraryFolderBar view={library} />}
      {filter !== 'system' && <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />}
      {list.isSuccess && visible.length === 0 && <p className={styles.hint}>{COPY.empty}</p>}
      <ul className={styles.grid}>
        {visible.map(style => (
          <li key={style.id} className={styles.card}>
            <StyleThumb style={style.style} name={style.name} userFonts={userFonts} />
            <div className={styles.cardHead}>
              <strong title={style.name}>{style.name}</strong>
              {style.kind === 'custom' && (
                <LibraryItemActions
                  view={library}
                  item={{ id: style.id, title: style.name }}
                  noun={COPY.noun}
                  remove={deleteSubtitleStyle}
                  extras={extrasOf(style)}
                />
              )}
            </div>
            <div className={styles.row}>
              <span className={styles.hint}>
                {style.kind === 'system'
                  ? COPY.systemBadge
                  : style.baseSystemKey
                    ? COPY.edited
                    : null}
                {style.usage > 0 ? ` ${COPY.usage(style.usage)}` : ''}
              </span>
            </div>
            <div className={styles.row}>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => router.push(`/app/subtitulos/estilos/${style.id}`)}
              >
                {style.kind === 'system' ? COPY.customize : COPY.edit}
              </Button>
              {style.kind === 'system' && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    actions.duplicate.mutate(style.id, {
                      onError: fail,
                      onSuccess: () => setMessage(COPY.duplicated(style.name)),
                    })
                  }
                >
                  Duplicar
                </Button>
              )}
              {kit && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    actions.setKitStyle.mutate(
                      { kitId: kit.id, styleId: style.id },
                      { onError: fail, onSuccess: () => setMessage(COPY.kitDone(kit.name)) },
                    )
                  }
                >
                  {COPY.kitDefault}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
