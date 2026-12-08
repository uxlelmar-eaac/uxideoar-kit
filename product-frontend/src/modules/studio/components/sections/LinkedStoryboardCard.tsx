'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { HiOutlinePhoto, HiOutlineRectangleStack } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Select } from '@/common/ui';
import {
  useCreateStoryboard,
  useLinkStoryboard,
  useStoryboardDetail,
  useStoryboardList,
} from '@/modules/storyboard/hooks/useStoryboard';
import { STORYBOARD_LIST_HREF, storyboardHref, storyboardSubtitle } from '@/modules/storyboard/lib/storyboardLabels';
import { useStudioProjectsQuery } from '../../hooks/useStudioProjectsQuery';
import styles from '../../styles/StudioProject.module.css';

const NONE = '';

const COPY = {
  group: 'Taller de escenas',
  open: 'Abrir en el taller',
  change: 'Cambiar guion gráfico',
  cancel: 'Cancelar',
  pick: 'Guion gráfico del taller',
  pickPlaceholder: 'Elige un guion gráfico…',
  use: 'Usar en este video',
  noneTitle: 'Arma las escenas en el taller',
  noneSubtitle:
    'Escenas con imagen, variantes, movimiento, transición y duración, con vista previa sobre la narración y versiones.',
  create: 'Crear con las escenas de este video',
  noBoards: 'Aún no tienes guiones gráficos en el taller.',
  goToWorkshop: 'Ir al taller',
};

/** Scenes workshop storyboard feeding a studio project, if any. */
export function useProjectStoryboard(projectId: string | null): { storyboardId: string | null } {
  const projects = useStudioProjectsQuery();
  const project = projectId ? projects.data?.find((item) => item.id === projectId) : undefined;
  return { storyboardId: project?.storyboardId ?? null };
}

function StoryboardPicker({ projectId, excludeId, onDone }: { projectId: string; excludeId: string | null; onDone?: () => void }) {
  const list = useStoryboardList();
  const link = useLinkStoryboard();
  const [choice, setChoice] = useState(NONE);
  const options = (list.data ?? []).filter((item) => item.id !== excludeId);

  if (list.isSuccess && options.length === 0) {
    return (
      <p className={styles.sourceHint}>
        {COPY.noBoards} <Link href={STORYBOARD_LIST_HREF}>{COPY.goToWorkshop}</Link>
      </p>
    );
  }
  return (
    <div className={styles.scriptPicker}>
      <Select
        id="project-storyboard-pick"
        label={COPY.pick}
        value={choice}
        placeholder={COPY.pickPlaceholder}
        onChange={(event) => setChoice(event.target.value)}
        options={options.map((item) => ({ value: item.id, label: `${item.title} · ${storyboardSubtitle(item)}` }))}
      />
      <div className={styles.scriptPickerActions}>
        {onDone && (
          <Button size="sm" variant="ghost" onClick={onDone}>
            {COPY.cancel}
          </Button>
        )}
        <Button
          size="sm"
          disabled={!choice}
          loading={link.isPending}
          onClick={() => link.mutate({ storyboardId: choice, projectId }, { onSuccess: () => onDone?.() })}
        >
          {COPY.use}
        </Button>
      </div>
      {link.error && (
        <p role="alert" className={styles.sourceHint}>
          {link.error.message}
        </p>
      )}
    </div>
  );
}

/**
 * Escenas section of a project: the workshop storyboard whose scenes it uses
 * (open, change) or the way to create one from this video's scenes.
 */
export default function LinkedStoryboardCard({ projectId }: { projectId: string | null }) {
  const router = useRouter();
  const { storyboardId } = useProjectStoryboard(projectId);
  const storyboard = useStoryboardDetail(storyboardId);
  const create = useCreateStoryboard();
  const [changing, setChanging] = useState(false);

  if (!projectId) return null;

  if (!storyboardId) {
    return (
      <BoxedList title={COPY.group}>
        <ActionRow
          prefix={<HiOutlineRectangleStack size={20} />}
          title={COPY.noneTitle}
          subtitle={COPY.noneSubtitle}
          suffix={
            <Button
              size="sm"
              variant="secondary"
              loading={create.isPending}
              onClick={() =>
                create.mutate({ projectId }, { onSuccess: (created) => router.push(storyboardHref(created.id)) })
              }
            >
              {COPY.create}
            </Button>
          }
        />
        <li className={styles.scriptPickerRow}>
          <StoryboardPicker projectId={projectId} excludeId={null} />
          {create.error && (
            <p role="alert" className={styles.sourceHint}>
              {create.error.message}
            </p>
          )}
        </li>
      </BoxedList>
    );
  }

  const data = storyboard.data;
  return (
    <BoxedList title={COPY.group}>
      <ActionRow
        prefix={<HiOutlinePhoto size={20} />}
        title={data?.title ?? '…'}
        subtitle={data ? storyboardSubtitle(data) : undefined}
        suffix={
          <Button asChild size="sm" variant="secondary">
            <Link href={storyboardHref(storyboardId)}>{COPY.open}</Link>
          </Button>
        }
      />
      <li className={styles.scriptPickerRow}>
        {changing ? (
          <StoryboardPicker projectId={projectId} excludeId={storyboardId} onDone={() => setChanging(false)} />
        ) : (
          <div className={styles.scriptPickerActions}>
            <Button size="sm" variant="ghost" onClick={() => setChanging(true)}>
              {COPY.change}
            </Button>
          </div>
        )}
      </li>
    </BoxedList>
  );
}
