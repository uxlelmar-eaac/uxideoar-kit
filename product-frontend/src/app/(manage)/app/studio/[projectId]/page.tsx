import { getPageMetadata } from '@/common/meta/const/get-metadata';
import StudioPage from '@/modules/studio/components/StudioPage';

export const metadata = getPageMetadata({
  title: 'Estudio',
  description: 'Tu video por etapas: investigación, guion, voz, escenas y render.',
});

export default async function StudioProjectRoute({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ auto?: string }>;
}) {
  const [{ projectId }, { auto }] = await Promise.all([params, searchParams]);
  return <StudioPage key={projectId} autoStart={auto === '1'} projectId={projectId} />;
}
