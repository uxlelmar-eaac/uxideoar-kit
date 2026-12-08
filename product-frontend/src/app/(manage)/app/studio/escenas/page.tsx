import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { StoryboardListPage } from '@/modules/storyboard/components/StoryboardListPage';

export const metadata = getPageMetadata({
  title: 'Escenas',
  description: 'Guiones gráficos: tus guiones divididos en escenas con imagen, movimiento y duración.',
});

export default function StudioScenesRoute() {
  return <StoryboardListPage />;
}
