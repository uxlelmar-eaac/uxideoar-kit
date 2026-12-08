import { getPageMetadata } from '@/common/meta/const/get-metadata';
import StyleEditorPage from '@/modules/subtitles/components/StyleEditorPage';

export const metadata = getPageMetadata({
  title: 'Editar estilo de subtítulos',
  description: 'Letra, colores, caja, animaciones y palabras clave de un estilo de subtítulos.',
});

export default async function SubtitleStyleRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StyleEditorPage id={id} />;
}
