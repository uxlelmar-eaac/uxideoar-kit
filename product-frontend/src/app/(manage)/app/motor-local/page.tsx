import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { isKitLocalMode } from '@/common/core/access/kitLocalMode';
import { MotorLocalPage } from '@/modules/motor-local/components/MotorLocalPage';

export const dynamic = 'force-dynamic';

export default function AppMotorLocalPage() {
  if (!isKitLocalMode()) {
    redirect('/app');
  }
  return (
    <Suspense fallback={null}>
      <MotorLocalPage />
    </Suspense>
  );
}
