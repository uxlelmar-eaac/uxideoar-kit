'use client';

import styles from '../../styles/ProfilePage.module.css';
import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { HiArrowRightOnRectangle } from 'react-icons/hi2';
import { LOGIN_PATH } from '@/common/core/access';
import { Button, PageHeader, Skeleton, Tabs } from '@/common/ui';
import { postAuthLogout } from '../../api/auth-session.api';
import { useManagerCurrentUser } from '../../hooks/useManagerCurrentUser';
import ChangePasswordForm from './ChangePasswordForm';
import DeleteAccountButton from './DeleteAccountButton';
import EmailVerification from './EmailVerification';
import ProfileForm from './ProfileForm';
import ProfilePreferences from './ProfilePreferences';
import ColorSettingsEditor from '../settings/ColorSettingsEditor';
import ProfileVerticalField from '@/modules/creative/components/ProfileVerticalField';

/** Log out from Profile too: on phones the bottom nav has no sidebar footer. */
function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return async () => {
    await postAuthLogout().catch(() => undefined);
    queryClient.clear();
    router.replace(LOGIN_PATH);
    router.refresh();
  };
}

const ProfilePage: React.FC = () => {
  const { data: user, isPending: loading } = useManagerCurrentUser();
  const logout = useLogout();

  if (loading) {
    return (
      <div className={styles.container} aria-busy="true">
        <Skeleton width="40%" height="2rem" />
        <Skeleton height="12rem" />
      </div>
    );
  }

  const account = (
    <div className={styles.panel}>
      <EmailVerification email={user?.email || ''} isEmailVerified={user?.isEmailVerified} />
      <ProfileForm user={user ?? undefined} />
      <div className={styles.accountActions}>
        <Button variant="secondary" iconStart={<HiArrowRightOnRectangle aria-hidden />} onClick={logout}>
          {'Cerrar sesión'}
        </Button>
        <DeleteAccountButton />
      </div>
    </div>
  );

  return (
    <div className={styles.container}>
      <PageHeader title="Mi perfil" subtitle="Tus datos, tu seguridad, los colores y cómo se ve el menú." />
      <Tabs
        label="Secciones del perfil"
        className={styles.tabs}
        items={[
          { id: 'account', label: 'Cuenta', content: account },
          // These operate on `/users/me`: identity comes from the JWT, not from props.
          { id: 'security', label: 'Seguridad', content: <div className={styles.panel}><ChangePasswordForm /></div> },
          { id: 'appearance', label: 'Apariencia', content: <div className={styles.panel}><ColorSettingsEditor /></div> },
          { id: 'preferences', label: 'Preferencias', content: <div className={styles.panel}><ProfilePreferences /></div> },
          { id: 'studio', label: 'Estudio', content: <div className={styles.panel}><ProfileVerticalField /></div> },
        ]}
      />
    </div>
  );
};

export default ProfilePage;
