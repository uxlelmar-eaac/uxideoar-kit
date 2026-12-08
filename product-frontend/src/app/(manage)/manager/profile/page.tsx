import { getPageMetadata } from '@/common/meta/const/get-metadata';
import ProfilePage from '@/modules/manager/components/profile/ProfilePage';

export const metadata = getPageMetadata({
  title: 'Mi perfil',
  description: 'Gestiona tus datos, tu contraseña y los colores de la aplicación.',
});

export default ProfilePage;
