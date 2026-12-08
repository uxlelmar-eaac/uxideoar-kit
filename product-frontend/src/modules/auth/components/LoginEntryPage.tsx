import LoginClient from '@/modules/auth/components/login/LoginClient';
import ProductPitch from '@/modules/auth/components/ProductPitch';
import styles from '@/modules/auth/styles/login-entry.module.css';
import { Spinner } from '@/common/ui';
import { Suspense } from 'react';

/**
 * Split screen: pitch on the left, form on the right; on phones the form comes first.
 * Skipping the login is `LoginClient`'s job once the API confirms the session:
 * redirecting here on the cookie alone looped /login <-> panel when the JWT was stale.
 */
export default function LoginEntryPage() {
  return (
    <div className={styles.mainPage}>
      <div className={styles.pitchPane}>
        <ProductPitch />
      </div>
      <div className={styles.formPane}>
        <Suspense fallback={<Spinner label="Cargando" />}>
          <LoginClient />
        </Suspense>
      </div>
    </div>
  );
}
