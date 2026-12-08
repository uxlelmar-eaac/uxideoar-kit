import { getPageMetadata } from '@/common/meta/const/get-metadata';
import AvatarsPage from '@/modules/avatars/components/AvatarsPage';

export const metadata = getPageMetadata({
  title: 'Avatares',
  description:
    'Personajes visuales con su set de tomas transparentes para poner stop motion sobre tus videos.',
});

export default AvatarsPage;
