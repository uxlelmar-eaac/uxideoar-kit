import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { StoryboardWorkspace } from '@/modules/storyboard/components/StoryboardWorkspace';

export const metadata = getPageMetadata({
  title: 'Taller de escenas',
  description: 'Escenas con su texto, imagen, movimiento y duración, listas para el video.',
});

export default async function StoryboardWorkspaceRoute({ params }: { params: Promise<{ storyboardId: string }> }) {
  const { storyboardId } = await params;
  return <StoryboardWorkspace key={storyboardId} storyboardId={storyboardId} />;
}
