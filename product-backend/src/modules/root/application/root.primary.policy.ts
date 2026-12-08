import { InternalServerErrorException } from '@nestjs/common';

/**
 * Correo con el que se sembró el raíz (`SUR_SEED_EMAIL`).
 *
 * Ya NO identifica al raíz primario: esa identidad es la columna
 * `isPrimaryRoot`, para que cambiar el correo en la interfaz no lo deje
 * borrable. Este helper sigue disponible para quien necesite el valor de
 * arranque configurado en el entorno.
 *
 * FALLA EXPLÍCITAMENTE si no está definido: antes devolvía `undefined` y todas
 * las políticas `isPrimaryRoot*` pasaban a devolver `false`, es decir, un
 * despliegue con la variable mal escrita dejaba al ROOT principal degradable y
 * borrable sin ningún aviso.
 */
export function getPrimaryRootEmail(): string {
  const email = process.env.SUR_SEED_EMAIL ?? process.env.SUR_EMAIL;

  if (!email || email.trim() === '') {
    throw new InternalServerErrorException(
      'Configuración inválida: falta SUR_SEED_EMAIL (o el alias deprecado SUR_EMAIL). ' +
        'Sin ella no se pueden aplicar las protecciones del usuario ROOT principal.',
    );
  }

  return email.trim();
}
