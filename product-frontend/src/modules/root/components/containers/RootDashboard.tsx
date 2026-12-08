'use client';

import { Suspense } from 'react';
import { UsersListContainer } from './UsersListContainer';

/**
 * Contenido del panel ROOT. El guard y la sidebar los aporta
 * `src/app/(manage)/root/layout.tsx` (PanelShellLayout); los saltos entre
 * paneles viven en la propia sidebar (grupo Plataforma).
 *
 * El `Suspense` lo exige `useSearchParams` del listado (lee `?vista=` y
 * `?accion=`): sin borde, el prerender de `/root` falla en el build.
 */
export function RootDashboard() {
  return (
    <Suspense fallback={null}>
      <UsersListContainer />
    </Suspense>
  );
}
