import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { AudioWorkspace } from '@/modules/audio/components/AudioWorkspace';

export const metadata = getPageMetadata({
  title: 'Taller de voz y música',
  description: 'Narración por bloques, música por secciones, efectos y mezcla.',
});

export default async function AudioWorkspaceRoute({ params }: { params: Promise<{ trackId: string }> }) {
  const { trackId } = await params;
  return <AudioWorkspace key={trackId} trackId={trackId} />;
}
