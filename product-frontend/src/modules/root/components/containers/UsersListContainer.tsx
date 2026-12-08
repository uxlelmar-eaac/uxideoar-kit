'use client';

import { Button, Checkbox, Input, Select } from '@/common/ui';
import { describeApiError } from '@/common/api/ApiError';
import { ConfirmDialog } from '@/common/notifications/ConfirmDialog';
import { useNotification } from '@/common/notifications/useNotification';
import styles from '@/modules/root/styles/UsersList.layout.module.css';
import actionStyles from '@/modules/root/styles/UsersList.actions.module.css';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { HiOutlineChartBar, HiUserGroup } from 'react-icons/hi2';
import { useInvalidateRootQueries, useRootUserMutations } from '../../hooks/useRootUserMutations';
import { useRootUsers } from '../../hooks/useRootUsers';
import { ROOT_OPEN_CREATE_USER_EVENT } from '../../model/root.events';
import type { RootUser } from '../../types/root.types';
import { ErrorState } from '../ui/ErrorState';
import { Pagination } from '../ui/Pagination';
import { RootUsersTable } from '../ui/RootUsersTable';
import { ChangePasswordModalContainer } from './ChangePasswordModalContainer';
import { ChangeRoleModalContainer } from './ChangeRoleModalContainer';
import { CreateUserModalContainer } from './CreateUserModalContainer';
import { UserEditModalContainer } from './UserEditModalContainer';

const PAGE_SIZE = 12;
const ROLES = [
  '',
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
];

/**
 * Listado de usuarios del panel ROOT.
 *
 * Ya no existe el bus de eventos `root-dashboard-refresh`: no tenía ningún
 * `addEventListener` al otro lado. Quien refresca el dashboard y las stats tras
 * mutar es React Query, invalidando `rootQueryKeys.all` desde
 * `useRootUserMutations`.
 */
export function UsersListContainer() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const vistaParam = searchParams.get('vista');
  const accionParam = searchParams.get('accion');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedRole, setSelectedRole] = useState('');
  const [includeDeleted, setIncludeDeleted] = useState(vistaParam === 'papelera');
  const [selectedUser, setSelectedUser] = useState<RootUser | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ userId: number } | null>(null);
  // Purga: el único paso irreversible del ciclo, así que se confirma aparte.
  const [purgeConfirm, setPurgeConfirm] = useState<RootUser | null>(null);
  const { notify } = useNotification();

  // La sidebar enlaza a `/root?vista=papelera`: al navegar entre Inicio y
  // Papelera el checkbox se sincroniza solo (el toggle manual no toca la URL).
  useEffect(() => {
    setIncludeDeleted(vistaParam === 'papelera');
    setPage(1);
  }, [vistaParam]);

  // Acción rápida "Crear" del pie de la sidebar (puente de eventos: la
  // sidebar vive en el módulo manager y este modal aquí).
  useEffect(() => {
    const openCreate = () => setShowCreateModal(true);
    window.addEventListener(ROOT_OPEN_CREATE_USER_EVENT, openCreate);
    return () => window.removeEventListener(ROOT_OPEN_CREATE_USER_EVENT, openCreate);
  }, []);

  // Deep-link `?accion=crear` (se llega desde otras páginas): abre una vez y
  // limpia la URL para que recargar no reabra el modal.
  useEffect(() => {
    if (accionParam !== 'crear') return;
    setShowCreateModal(true);
    router.replace(vistaParam === 'papelera' ? '/root?vista=papelera' : '/root');
  }, [accionParam, vistaParam, router]);

  const params = {
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    role: selectedRole || undefined,
    includeDeleted,
  };

  const { users, loading, error, pagination, refetch } = useRootUsers(params);
  const { remove, restore, purge } = useRootUserMutations();
  const invalidateRoot = useInvalidateRootQueries();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
  };

  const handleDeleteUser = useCallback(async (userId: number) => {
    setDeleteConfirm({ userId });
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleteConfirm) return;
    try {
      await remove(deleteConfirm.userId);
      setDeleteConfirm(null);
    } catch (err: unknown) {
      // Antes era un alert() nativo: bloqueante, sin estilos y sin anunciar
      // correctamente el error. Ahora usa el sistema de notificaciones (aria-live)
      // y muestra el requestId para poder darlo en soporte.
      notify(describeApiError(err, 'Error al eliminar el usuario'), 'error');
    }
  }, [deleteConfirm, notify, remove]);

  const handleRestoreUser = useCallback(
    async (userId: number) => {
      try {
        await restore(userId);
      } catch (err: unknown) {
        notify(describeApiError(err, 'Error al restaurar el usuario'), 'error');
      }
    },
    [notify, restore],
  );

  const handlePurgeUser = useCallback((user: RootUser) => {
    setPurgeConfirm(user);
  }, []);

  const confirmPurge = useCallback(async () => {
    if (!purgeConfirm) return;
    try {
      await purge(purgeConfirm.id);
      setPurgeConfirm(null);
    } catch (err: unknown) {
      notify(describeApiError(err, 'Error al eliminar definitivamente'), 'error');
    }
  }, [notify, purge, purgeConfirm]);

  if (loading) {
    return <div className={styles.loading}>Cargando usuarios...</div>;
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.headerContent}>
          <div>
            <h1 className={styles.title}>Gestión de Usuarios</h1>
            <p className={styles.subtitle}>Administra todos los usuarios del sistema</p>
          </div>
          <Link href="/root/stats" className={styles.statsLinkButton}>
            <HiOutlineChartBar />
            Ver estadísticas
          </Link>
        </div>
      </div>

      <div className={actionStyles.actionsSection}>
        <div className={actionStyles.searchSection}>
          <form onSubmit={handleSearch} className={actionStyles.searchForm}>
            <Input
              type="text"
              placeholder="Buscar por email, nombre o username..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className={actionStyles.searchInput}
              hideLabel
              label="Buscar usuarios"
            />
            <Button variant="secondary" type="submit">
              Buscar
            </Button>
          </form>
        </div>
        <div className={actionStyles.filtersSection}>
          <Select
            value={selectedRole}
            onChange={e => setSelectedRole(e.target.value)}
            className={actionStyles.roleFilter}
            hideLabel
            label="Filtrar por rol"
            options={ROLES.filter(Boolean).map(r => ({ value: r, label: r }))}
            placeholder="Todos los roles"
          />
          <Checkbox
            checked={includeDeleted}
            onChange={e => setIncludeDeleted(e.target.checked)}
            className={actionStyles.includeDeletedLabel}
            label="Incluir eliminados"
          />
        </div>
        <Button variant="primary" onClick={() => setShowCreateModal(true)}>
          Crear Nuevo Usuario
        </Button>
        <Button variant="secondary" onClick={invalidateRoot}>
          Actualizar panel
        </Button>
      </div>

      {error && <ErrorState error={error} onRetry={() => void refetch()} />}

      <RootUsersTable
        users={users}
        onEdit={u => {
          setSelectedUser(u);
          setShowEditModal(true);
        }}
        onPassword={u => {
          setSelectedUser(u);
          setShowPasswordModal(true);
        }}
        onRole={u => {
          setSelectedUser(u);
          setShowRoleModal(true);
        }}
        onDelete={handleDeleteUser}
        onRestore={handleRestoreUser}
        onPurge={handlePurgeUser}
      />

      {users.length === 0 && !loading && (
        <div className={styles.noUsers}>
          <HiUserGroup className={styles.noUsersIcon} />
          <p>No se encontraron usuarios</p>
        </div>
      )}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        onPrev={() => setPage(p => Math.max(1, p - 1))}
        onNext={() => setPage(p => Math.min(pagination.totalPages, p + 1))}
      />

      {showEditModal && selectedUser && (
        <UserEditModalContainer
          user={selectedUser}
          onClose={() => {
            setShowEditModal(false);
            setSelectedUser(null);
          }}
        />
      )}

      {showCreateModal && <CreateUserModalContainer onClose={() => setShowCreateModal(false)} />}

      {showPasswordModal && selectedUser && (
        <ChangePasswordModalContainer
          user={selectedUser}
          onClose={() => {
            setShowPasswordModal(false);
            setSelectedUser(null);
          }}
        />
      )}

      {showRoleModal && selectedUser && (
        <ChangeRoleModalContainer
          user={selectedUser}
          onClose={() => {
            setShowRoleModal(false);
            setSelectedUser(null);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={!!deleteConfirm}
        title="Mover a la papelera"
        message="El usuario irá a la papelera y podrá restaurarse después. No se borra nada definitivamente."
        confirmText="Mover a la papelera"
        cancelText="Cancelar"
        type="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm(null)}
      />

      <ConfirmDialog
        isOpen={!!purgeConfirm}
        title="Eliminar definitivamente"
        message={`Se borrará para siempre la cuenta ${purgeConfirm?.email ?? ''}. Esta acción es irreversible y no se puede restaurar.`}
        confirmText="Eliminar definitivamente"
        cancelText="Cancelar"
        type="danger"
        onConfirm={confirmPurge}
        onCancel={() => setPurgeConfirm(null)}
      />
    </div>
  );
}
