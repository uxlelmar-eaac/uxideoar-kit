import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { VideoWorkspace } from '@/modules/video/components/VideoWorkspace';

export const metadata = getPageMetadata({
  title: 'Taller de video',
  description: 'Montaje, formatos y calidad, subtítulos, portada, marca, render, cortes y publicación de un video.',
});

export default async function VideoWorkspaceRoute({ params }: { params: Promise<{ videoId: string }> }) {
  const { videoId } = await params;
  return <VideoWorkspace key={videoId} videoId={videoId} />;
}
