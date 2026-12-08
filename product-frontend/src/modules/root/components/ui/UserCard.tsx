'use client';

import { Badge, Button } from '@/common/ui';
import cardStyles from '@/modules/root/styles/UsersList.cards.module.css';
import type { RootUser } from '../../types/root.types';
import { formatDate, roleBadgeProps } from '../../utils/rootFormatters';

interface UserCardProps {
  user: RootUser;
  onEdit: (user: RootUser) => void;
  onPassword: (user: RootUser) => void;
  onRole: (user: RootUser) => void;
  onVerifyEmail: (userId: number) => void;
  onSendVerification: (userId: number) => void;
  onDelete: (userId: number) => void;
}

export function UserCard({
  user,
  onEdit,
  onPassword,
  onRole,
  onVerifyEmail,
  onSendVerification,
  onDelete,
}: UserCardProps) {
  return (
    <div
      className={`${cardStyles.userCard} ${user.isDeleted ? cardStyles.deletedUser : ''}`}
      data-testid={`user-card-${user.id}`}
    >
      <div className={cardStyles.userHeader}>
        <div className={cardStyles.userInfo}>
          <h3 className={cardStyles.userName}>{user.name || user.username || 'Sin nombre'}</h3>
          <p className={cardStyles.userEmail}>{user.email}</p>
          <Badge {...roleBadgeProps(user.role)} className={cardStyles.userRole}>
            {user.role}
          </Badge>
        </div>
        <div className={cardStyles.userStatus}>
          {user.isEmailVerified ? (
            <span className={cardStyles.verified}>Email Verificado</span>
          ) : (
            <span className={cardStyles.unverified}>Email No Verificado</span>
          )}
          {user.isDeleted && <span className={cardStyles.deleted}>Usuario Eliminado</span>}
        </div>
      </div>

      <div className={cardStyles.userDetails}>
        <p>
          <strong>ID:</strong> {user.id}
        </p>
        <p>
          <strong>UUID:</strong> {user.uuid}
        </p>
        <p>
          <strong>Plan:</strong> {user.plan || 'Sin plan'}
        </p>
        <p>
          <strong>Creado:</strong> {formatDate(user.createdAt)}
        </p>
        {user.lastLoginAt && (
          <p>
            <strong>Último login:</strong> {formatDate(user.lastLoginAt)}
          </p>
        )}
        {user.isDeleted && user.deleteReason && (
          <p>
            <strong>Motivo eliminación:</strong> {user.deleteReason}
          </p>
        )}
      </div>

      <div className={cardStyles.userActions}>
        <Button variant="secondary" onClick={() => onEdit(user)}>
          Editar
        </Button>
        <Button variant="secondary" onClick={() => onPassword(user)}>
          Contraseña
        </Button>
        <Button variant="secondary" onClick={() => onRole(user)}>
          Rol
        </Button>
        {!user.isEmailVerified && (
          <Button variant="secondary" onClick={() => onVerifyEmail(user.id)}>
            Verificar Email
          </Button>
        )}
        {!user.isEmailVerified && (
          <Button variant="secondary" onClick={() => onSendVerification(user.id)}>
            Enviar Código
          </Button>
        )}
        <Button variant="danger" onClick={() => onDelete(user.id)}>
          Eliminar
        </Button>
      </div>
    </div>
  );
}
