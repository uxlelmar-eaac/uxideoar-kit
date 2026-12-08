import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { ResearchListPage } from '@/modules/research/components/ResearchListPage';

export const metadata = getPageMetadata({
  title: 'Investigación',
  description: 'Taller de investigación: fuentes, brief con citas y el ángulo de tu video.',
});

export default function StudioResearchRoute() {
  return <ResearchListPage />;
}
