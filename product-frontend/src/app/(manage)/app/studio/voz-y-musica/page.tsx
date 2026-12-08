import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { AudioTrackListPage } from '@/modules/audio/components/AudioTrackListPage';

export const metadata = getPageMetadata({
  title: 'Voz y música',
  description: 'Narración por bloques, música, efectos y mezcla a partir de tus guiones.',
});

export default function StudioSoundRoute() {
  return <AudioTrackListPage />;
}
