import { getPageMetadata } from '@/common/meta/const/get-metadata';
import AiOverviewPanel from '@/modules/ai/components/AiOverviewPanel';

export const metadata = getPageMetadata({
  title: 'Conexiones de IA',
  description: 'Quién conectó cada proveedor de IA y si funciona.',
});

export default function RootAiRoute() {
  return <AiOverviewPanel />;
}
