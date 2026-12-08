import { redirect } from 'next/navigation';
import { isKitLocalMode } from '@/common/core/access/kitLocalMode';
import LoginEntryPage from '@/modules/auth/components/LoginEntryPage';

/** Raíz `/`: estudio en Kit local; login fuera del Kit. */
export default function KitOrLoginHome() {
  if (isKitLocalMode()) redirect('/app');
  return <LoginEntryPage />;
}
