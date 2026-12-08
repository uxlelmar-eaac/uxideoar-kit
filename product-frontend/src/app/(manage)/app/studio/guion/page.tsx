import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { ScriptListPage } from '@/modules/script/components/ScriptListPage';

export const metadata = getPageMetadata({
  title: 'Guion',
  description: 'Escribe guiones por bloques desde tus investigaciones.',
});

export default function StudioScriptRoute() {
  return <ScriptListPage />;
}
