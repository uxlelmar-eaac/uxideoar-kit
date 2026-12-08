'use client';

import Link from 'next/link';
import { HiOutlineBeaker, HiOutlineDocumentMagnifyingGlass } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button } from '@/common/ui';
import { useResearchDetail } from '@/modules/research/hooks/useResearch';
import { researchSubtitle } from '@/modules/research/lib/researchLabels';
import { useStudioProjectsQuery } from '../../hooks/useStudioProjectsQuery';

const WORKSHOP_HREF = '/app/studio/investigacion';

const COPY = {
  group: 'Taller de investigación',
  open: 'Abrir en el taller',
  angle: (hook: string) => `Ángulo: ${hook}`,
  noneTitle: '¿Quieres investigar a fondo?',
  noneSubtitle: 'En el taller agregas fuentes, buscas en la web y obtienes un brief con citas para este video.',
  goToWorkshop: 'Ir al taller',
};

/** Research workshop entry linked to a studio project, if any. */
export function useProjectResearchId(projectId: string | null): string | null {
  const projects = useStudioProjectsQuery();
  if (!projectId) return null;
  return projects.data?.find((project) => project.id === projectId)?.researchId ?? null;
}

function LinkedRow({ researchId }: { researchId: string }) {
  const research = useResearchDetail(researchId);
  const data = research.data;
  const angle = data?.brief?.angles.find((item) => item.id === data.chosenAngleId);
  const href = `${WORKSHOP_HREF}/${researchId}`;
  return (
    <ActionRow
      prefix={<HiOutlineBeaker size={20} />}
      title={data?.title ?? '…'}
      subtitle={data ? [researchSubtitle(data), angle ? COPY.angle(angle.hook) : null].filter(Boolean).join(' · ') : undefined}
      suffix={
        <Button asChild size="sm" variant="secondary">
          <Link href={href}>{COPY.open}</Link>
        </Button>
      }
    />
  );
}

/** Research section of a project: the workshop research it uses, or an invitation to open one. */
export default function LinkedResearchCard({ projectId }: { projectId: string | null }) {
  const researchId = useProjectResearchId(projectId);
  return (
    <BoxedList title={COPY.group}>
      {researchId ? (
        <LinkedRow researchId={researchId} />
      ) : (
        <ActionRow
          prefix={<HiOutlineDocumentMagnifyingGlass size={20} />}
          title={COPY.noneTitle}
          subtitle={COPY.noneSubtitle}
          suffix={
            <Button asChild size="sm" variant="ghost">
              <Link href={WORKSHOP_HREF}>{COPY.goToWorkshop}</Link>
            </Button>
          }
        />
      )}
    </BoxedList>
  );
}
