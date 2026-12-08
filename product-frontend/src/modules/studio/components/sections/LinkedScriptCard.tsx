'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { HiOutlineDocumentText, HiOutlinePencilSquare } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Select } from '@/common/ui';
import type { ScriptDetail } from '@/modules/script/api/scripts.api';
import { useCreateScript, useLinkScript, useScriptDetail, useScriptList } from '@/modules/script/hooks/useScript';
import { SCRIPT_LIST_HREF, scriptHref, scriptSubtitle, toNarration } from '@/modules/script/lib/scriptLabels';
import { useStudioProjectsQuery } from '../../hooks/useStudioProjectsQuery';
import styles from '../../styles/StudioProject.module.css';

const NONE = '';

const COPY = {
  group: 'Taller de guion',
  open: 'Abrir en el taller',
  refresh: 'Traer la última versión',
  refreshHint: 'Vuelve a copiar el guion del taller en este video.',
  change: 'Cambiar guion',
  cancel: 'Cancelar',
  pick: 'Guion del taller',
  pickPlaceholder: 'Elige un guion listo…',
  use: 'Usar en este video',
  noneTitle: 'Escribe el guion en el taller',
  noneSubtitle:
    'Parte de la investigación del video, con gancho, desarrollo y cierre, hechos citados, revisión, versiones y lectura en voz alta.',
  create: 'Crear desde la investigación de este video',
  createBlank: 'Crear guion en el taller',
  noReady: 'Aún no tienes guiones listos en el taller.',
  goToWorkshop: 'Ir al taller',
};

/** Workshop script narrating a studio project, if any. */
export function useProjectScript(projectId: string | null): { scriptId: string | null; researchId: string | null } {
  const projects = useStudioProjectsQuery();
  const project = projectId ? projects.data?.find((item) => item.id === projectId) : undefined;
  return { scriptId: project?.scriptId ?? null, researchId: project?.researchId ?? null };
}

function ScriptPicker({
  projectId,
  excludeId,
  onLinked,
  onCancel,
}: {
  projectId: string;
  excludeId: string | null;
  onLinked: (script: ScriptDetail) => void;
  onCancel?: () => void;
}) {
  const list = useScriptList();
  const link = useLinkScript();
  const [choice, setChoice] = useState(NONE);
  const ready = (list.data ?? []).filter((item) => item.status === 'READY' && item.id !== excludeId);

  if (list.isSuccess && ready.length === 0) {
    return (
      <p className={styles.sourceHint}>
        {COPY.noReady} <Link href={SCRIPT_LIST_HREF}>{COPY.goToWorkshop}</Link>
      </p>
    );
  }
  return (
    <div className={styles.scriptPicker}>
      <Select
        id="project-script-pick"
        label={COPY.pick}
        value={choice}
        placeholder={COPY.pickPlaceholder}
        onChange={(event) => setChoice(event.target.value)}
        options={ready.map((item) => ({ value: item.id, label: `${item.title} · ${scriptSubtitle(item)}` }))}
      />
      <div className={styles.scriptPickerActions}>
        {onCancel && (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            {COPY.cancel}
          </Button>
        )}
        <Button
          size="sm"
          disabled={!choice}
          loading={link.isPending}
          onClick={() => link.mutate({ scriptId: choice, projectId }, { onSuccess: onLinked })}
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
 * Guion section of a project: the workshop script that narrates it (open,
 * refresh, change) or the way to start one from this video's research.
 */
export default function LinkedScriptCard({
  projectId,
  onScriptLinked,
}: {
  projectId: string | null;
  /** The project's `script.md` now holds this narration. */
  onScriptLinked: (narration: string) => void;
}) {
  const router = useRouter();
  const { scriptId, researchId } = useProjectScript(projectId);
  const script = useScriptDetail(scriptId);
  const link = useLinkScript();
  const create = useCreateScript();
  const [changing, setChanging] = useState(false);

  const linked = (result: ScriptDetail) => {
    setChanging(false);
    onScriptLinked(toNarration(result.blocks));
  };

  if (!projectId) return null;

  if (!scriptId) {
    return (
      <BoxedList title={COPY.group}>
        <ActionRow
          prefix={<HiOutlinePencilSquare size={20} />}
          title={COPY.noneTitle}
          subtitle={COPY.noneSubtitle}
          suffix={
            <Button
              size="sm"
              variant="secondary"
              loading={create.isPending}
              onClick={() =>
                create.mutate(
                  { projectId, researchId: researchId ?? undefined },
                  { onSuccess: (created) => router.push(scriptHref(created.id)) },
                )
              }
            >
              {researchId ? COPY.create : COPY.createBlank}
            </Button>
          }
        />
        <li className={styles.scriptPickerRow}>
          <ScriptPicker projectId={projectId} excludeId={null} onLinked={linked} />
          {create.error && (
            <p role="alert" className={styles.sourceHint}>
              {create.error.message}
            </p>
          )}
        </li>
      </BoxedList>
    );
  }

  const data = script.data;
  return (
    <BoxedList title={COPY.group}>
      <ActionRow
        prefix={<HiOutlineDocumentText size={20} />}
        title={data?.title ?? '…'}
        subtitle={data ? scriptSubtitle(data) : undefined}
        suffix={
          <Button asChild size="sm" variant="secondary">
            <Link href={scriptHref(scriptId)}>{COPY.open}</Link>
          </Button>
        }
      />
      <li className={styles.scriptPickerRow}>
        {changing ? (
          <ScriptPicker
            projectId={projectId}
            excludeId={scriptId}
            onLinked={linked}
            onCancel={() => setChanging(false)}
          />
        ) : (
          <div className={styles.scriptPickerActions}>
            <Button
              size="sm"
              variant="ghost"
              title={COPY.refreshHint}
              loading={link.isPending}
              disabled={!data || data.wordCount === 0}
              onClick={() => link.mutate({ scriptId, projectId }, { onSuccess: linked })}
            >
              {COPY.refresh}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setChanging(true)}>
              {COPY.change}
            </Button>
          </div>
        )}
        {link.error && (
          <p role="alert" className={styles.sourceHint}>
            {link.error.message}
          </p>
        )}
      </li>
    </BoxedList>
  );
}
