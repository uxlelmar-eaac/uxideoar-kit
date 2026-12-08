import { getPageMetadata } from '@/common/meta/const/get-metadata';
import AvatarStudioPage from '@/modules/avatars/components/AvatarStudioPage';

export const metadata = getPageMetadata({
  title: 'Avatar',
  description: 'Imagen ancla, set de tomas y revisión de un avatar.',
});

export default async function AvatarRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AvatarStudioPage id={id} />;
}
