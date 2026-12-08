'use client';

import dynamic from 'next/dynamic';

const StatsPageContainer = dynamic(
  () =>
    import('@/modules/root/components/containers/StatsPageContainer').then(
      m => m.StatsPageContainer,
    ),
  { ssr: false },
);

/**
 * Guard y sidebar los aporta `src/app/(manage)/root/layout.tsx`; los saltos
 * entre paneles viven en la propia sidebar (grupo Plataforma).
 */
export default function RootStatsRoute() {
  return <StatsPageContainer />;
}
