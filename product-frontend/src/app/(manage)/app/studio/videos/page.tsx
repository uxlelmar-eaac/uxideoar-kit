import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { VideoListPage } from '@/modules/video/components/VideoListPage';

export const metadata = getPageMetadata({
  title: 'Videos',
  description: 'Taller de videos: montaje, render multiformato, subtítulos, portada, marca, cortes y publicación.',
});

export default function StudioVideosRoute() {
  return <VideoListPage />;
}
