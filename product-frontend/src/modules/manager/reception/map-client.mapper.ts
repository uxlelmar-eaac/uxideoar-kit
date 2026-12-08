import { mapCurrentUser } from '@/common/api/current-user.api';
import type { Client } from '@/modules/auth/types/client.types';

/**
 * Adapta el JSON crudo de `GET /users/me` al tipo de vista `Client`.
 *
 * Antes esto era un `as Client` sobre el objeto recibido: cualquier cambio del
 * backend (o un campo ausente) se colaba hasta la UI convertido en `undefined`.
 * Ahora delega en `mapCurrentUser`, que VALIDA los campos obligatorios (id,
 * email), normaliza el rol contra `USER_ROLES` (desconocido ⇒ `null`) y el plan
 * contra `USER_PLANS`, y lanza `ApiError` si la respuesta no cumple el contrato.
 */
export function mapClientFromMeResponse(data: unknown): Client {
  return mapCurrentUser(data);
}
