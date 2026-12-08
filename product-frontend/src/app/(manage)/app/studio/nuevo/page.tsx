import { getPageMetadata } from '@/common/meta/const/get-metadata';
import StudioStartPage from '@/modules/studio/components/StudioStartPage';

export const metadata = getPageMetadata({
  title: 'Nuevo video',
  description: 'Elige un estilo, escribe el tema y el estudio arma el video.',
});

export default function StudioStartRoute() {
  return <StudioStartPage />;
}
