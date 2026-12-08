import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { ResearchWorkspace } from '@/modules/research/components/ResearchWorkspace';

export const metadata = getPageMetadata({
  title: 'Taller de investigación',
  description: 'Fuentes, brief con citas, preguntas y el ángulo de tu video.',
});

export default async function ResearchWorkspaceRoute({ params }: { params: Promise<{ researchId: string }> }) {
  const { researchId } = await params;
  return <ResearchWorkspace key={researchId} researchId={researchId} />;
}
