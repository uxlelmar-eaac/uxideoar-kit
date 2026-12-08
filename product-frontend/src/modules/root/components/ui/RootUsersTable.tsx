'use client';

import { Badge, Button } from '@/common/ui';
import React, { useMemo } from 'react';
import {
  createColumnHelper,
  useReactTable,
  getCoreRowModel,
  flexRender,
  type Row,
} from '@tanstack/react-table';
import type { RootUser } from '../../types/root.types';
import { roleBadgeProps } from '../../utils/rootFormatters';
import styles from '../../styles/RootUsersTable.module.css';

interface RootUsersTableProps {
  users: RootUser[];
  onEdit: (user: RootUser) => void;
  onPassword: (user: RootUser) => void;
  onRole: (user: RootUser) => void;
  onDelete: (userId: number) => void;
  onRestore: (userId: number) => void;
  onPurge: (user: RootUser) => void;
}

const columnHelper = createColumnHelper<RootUser>();

function ActionsCell({
  row,
  onEdit,
  onPassword,
  onRole,
  onDelete,
  onRestore,
  onPurge,
}: {
  row: Row<RootUser>;
  onEdit: (user: RootUser) => void;
  onPassword: (user: RootUser) => void;
  onRole: (user: RootUser) => void;
  onDelete: (userId: number) => void;
  onRestore: (userId: number) => void;
  onPurge: (user: RootUser) => void;
}) {
  const user = row.original;
  return (
    <div className={styles.actionsCell}>
      <Button size="sm" variant="secondary" onClick={() => onEdit(user)} title="Editar">
        Editar
      </Button>
      <Button size="sm" variant="secondary" onClick={() => onPassword(user)} title="Contraseña">
        Contraseña
      </Button>
      <Button size="sm" variant="secondary" onClick={() => onRole(user)} title="Rol">
        Rol
      </Button>
      {user.isDeleted ? (
        <>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onRestore(user.id)}
            title="Restaurar"
          >
            Restaurar
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => onPurge(user)}
            title="Eliminar definitivamente"
          >
            Eliminar definitivo
          </Button>
        </>
      ) : (
        <Button size="sm" variant="danger" onClick={() => onDelete(user.id)} title="Eliminar">
          Eliminar
        </Button>
      )}
    </div>
  );
}

export function RootUsersTable({
  users,
  onEdit,
  onPassword,
  onRole,
  onDelete,
  onRestore,
  onPurge,
}: RootUsersTableProps) {
  const columns = useMemo(
    () => [
      columnHelper.accessor('id', { header: 'ID', cell: info => info.getValue(), size: 60 }),
      columnHelper.accessor(row => row.name || row.username || 'Sin nombre', {
        id: 'name',
        header: 'Nombre',
        cell: info => info.getValue(),
      }),
      columnHelper.accessor('email', { header: 'Email', cell: info => info.getValue() }),
      columnHelper.accessor('role', {
        header: 'Rol',
        cell: info => (
          <Badge {...roleBadgeProps(info.getValue())} className={styles.roleBadge}>
            {info.getValue()}
          </Badge>
        ),
      }),
      columnHelper.accessor(row => row.plan || 'Sin plan', {
        id: 'plan',
        header: 'Plan',
        cell: info => info.getValue(),
        size: 100,
      }),
      columnHelper.accessor('isEmailVerified', {
        header: 'Verificado',
        cell: info => (info.getValue() ? 'Sí' : 'No'),
        size: 80,
      }),
      columnHelper.accessor('isDeleted', {
        header: 'Estado',
        cell: info => {
          const row = info.row.original;
          if (row.deletionStage === 'PENDING_PURGE') return 'Para purga';
          return info.getValue() ? 'En papelera' : 'Activo';
        },
        size: 90,
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Acciones',
        cell: ({ row }) => (
          <ActionsCell
            row={row}
            onEdit={onEdit}
            onPassword={onPassword}
            onRole={onRole}
            onDelete={onDelete}
            onRestore={onRestore}
            onPurge={onPurge}
          />
        ),
      }),
    ],
    [onEdit, onPassword, onRole, onDelete, onRestore, onPurge],
  );

  const table = useReactTable({
    data: users,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className={styles.wrapper}>
      {/* Sin role="grid": no se implementa la navegación por celdas con teclado
          que ese rol exige, así que la tabla se anuncia como tabla de datos. */}
      <table className={styles.table}>
        <caption className={styles.caption}>Usuarios de la plataforma</caption>
        <thead>
          {table.getHeaderGroups().map(hg => (
            <tr key={hg.id}>
              {hg.headers.map(h => (
                <th key={h.id} className={styles.th} scope="col">
                  {flexRender(h.column.columnDef.header, h.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map(row => (
            <tr key={row.id} className={row.original.isDeleted ? styles.deletedRow : undefined}>
              {row.getVisibleCells().map(cell => (
                <td key={cell.id} className={styles.td}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
