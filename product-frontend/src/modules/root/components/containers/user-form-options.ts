import type { SelectOption } from '@/common/ui';

/** Roles asignables desde el panel ROOT (antes duplicados en 3 modales). */
export const ROLE_OPTIONS: readonly SelectOption[] = [
  'ROOT',
  'ADMIN',
  'MODERATOR',
  'MANAGER',
  'EDITOR',
  'VIEWER',
  'AUDITOR',
  'DEVELOPER',
  'CLIENT',
  'GUEST',
].map(r => ({ value: r, label: r }));

/** Planes de suscripción disponibles. */
export const PLAN_OPTIONS: readonly SelectOption[] = [
  { value: 'free', label: 'Gratuito' },
  { value: 'pro_monthly', label: 'Pro mensual' },
  { value: 'pro_semestral', label: 'Pro semestral' },
  { value: 'pro_anual', label: 'Pro anual' },
];
