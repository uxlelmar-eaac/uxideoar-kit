import { KIT_PROFILES } from '../../../common/domain/kit-profiles';

/**
 * Servicios que se pueden pedir en `GET /logs/stream?service=`. Se devuelve el
 * arreglo de nombres de servicio de compose (vacio = todos). Cualquier otra
 * cadena se ignora: jamás llega sin validar a los argumentos de spawn.
 */
export const sanitizeLogService = (service: string): string[] => {
  const requested = service.trim().toLowerCase();
  if (!requested || requested === 'all') return [];
  const composeServiceNames = new Set<string>([
    'db',
    'backend',
    'frontend',
    ...Object.values(KIT_PROFILES).map(profile => profile.composeService),
  ]);
  return composeServiceNames.has(requested) ? [requested] : [];
};
