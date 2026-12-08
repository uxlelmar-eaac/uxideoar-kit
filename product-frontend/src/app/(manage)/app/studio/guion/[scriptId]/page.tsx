import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { ScriptWorkspace } from '@/modules/script/components/ScriptWorkspace';

export const metadata = getPageMetadata({
  title: 'Taller de guion',
  description: 'Gancho, desarrollo y cierre con los hechos de tu investigación.',
});

export default async function ScriptWorkspaceRoute({ params }: { params: Promise<{ scriptId: string }> }) {
  const { scriptId } = await params;
  return <ScriptWorkspace key={scriptId} scriptId={scriptId} />;
}
