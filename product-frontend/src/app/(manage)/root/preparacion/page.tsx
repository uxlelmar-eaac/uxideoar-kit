import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { PreparationPageContainer } from '@/modules/root/components/containers/PreparationPageContainer';

export const metadata = getPageMetadata({
  title: 'Preparación',
  description: 'Qué necesita la máquina que corre la aplicación y si este servidor ya lo tiene.',
});

export default function RootPreparationRoute() {
  return <PreparationPageContainer />;
}
