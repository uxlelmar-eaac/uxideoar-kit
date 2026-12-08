import { isKitLocalMode } from '@/common/core/access/kitLocalMode';
import { getPageMetadata } from '@/common/meta/const/get-metadata';

export const metadata = getPageMetadata(
  isKitLocalMode()
    ? {
        title: 'Mi estudio',
        description: 'Trabajo local de Uxideoar: proyectos, guion y etapas.',
      }
    : {
        title: 'Iniciar sesión',
        description:
          'Accede a tu cuenta para entrar al panel que corresponde a tu rol.',
      },
);

export { default } from './KitLocalLoginRedirect';
