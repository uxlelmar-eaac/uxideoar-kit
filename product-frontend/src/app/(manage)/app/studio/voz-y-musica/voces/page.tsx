import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { VoiceLibraryPage } from '@/modules/voices/components/VoiceLibraryPage';

export const metadata = getPageMetadata({
  title: 'Biblioteca de voces',
  description: 'Clonado de voz local, ajustes de tono, velocidad y timbre, y tus voces guardadas.',
});

export default function StudioVoiceLibraryRoute() {
  return <VoiceLibraryPage />;
}
