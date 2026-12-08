import { redirect } from 'next/navigation';
import { isKitLocalMode } from '@/common/core/access/kitLocalMode';
import LoginEntryPage from '@/modules/auth/components/LoginEntryPage';

/** `/login` no aplica en Kit local. */
export default function KitLocalLoginRedirect() {
  if (isKitLocalMode()) redirect('/app');
  return <LoginEntryPage />;
}
