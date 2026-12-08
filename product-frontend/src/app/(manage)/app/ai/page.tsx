import { getPageMetadata } from '@/common/meta/const/get-metadata';
import AiConnectionsPanel from '@/modules/ai/components/AiConnectionsPanel';

export const metadata = getPageMetadata({
  title: 'Conexiones de IA',
  description: 'Conecta tus proveedores de IA con tus propias llaves.',
});

export default function AppAiRoute() {
  return <AiConnectionsPanel />;
}
