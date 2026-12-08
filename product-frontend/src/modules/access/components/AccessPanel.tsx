'use client';

import { Button, SegmentedControl, Select } from '@/common/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { HiOutlineArrowLeft } from 'react-icons/hi2';
import {
  MODULE_ACCESS_LABEL,
  MODULE_ACCESS_LEVELS,
  type ModuleAccessLevel,
} from '../api/module-access.api';
import {
  useAccessUsersQuery,
  useSetUserAccessMutation,
  useUserAccessQuery,
} from '../hooks/useModuleAccess';
import styles from '../styles/AccessPanel.module.css';

/**
 * Root panel: pick a user and decide, module by module, what they may do.
 * The catalog comes from the backend; this screen never invents a module.
 */
export default function AccessPanel() {
  const users = useAccessUsersQuery();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Record<string, ModuleAccessLevel>>({});

  useEffect(() => {
    if (selectedId === null && users.data && users.data.length > 0) {
      setSelectedId(users.data[0].id);
    }
  }, [users.data, selectedId]);

  const access = useUserAccessQuery(selectedId);
  const save = useSetUserAccessMutation(selectedId);

  useEffect(() => {
    if (access.data) {
      setDraft(Object.fromEntries(access.data.modules.map(entry => [entry.id, entry.level])));
    }
  }, [access.data]);

  const selectedUser = users.data?.find(user => user.id === selectedId);
  const isRootUser = selectedUser?.role === 'ROOT';
  const delegable = access.data?.modules.filter(entry => entry.delegable) ?? [];
  const isDirty =
    access.data !== undefined &&
    delegable.some(entry => (draft[entry.id] ?? entry.level) !== entry.level);

  const handleSave = () => {
    if (!access.data || selectedId === null) {
      return;
    }
    save.mutate(
      access.data.modules
        .filter(entry => entry.delegable)
        .map(entry => ({ moduleId: entry.id, level: draft[entry.id] ?? entry.level })),
    );
  };

  return (
    <section className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <span className={styles.eyebrow}>Panel root</span>
          <h1 className={styles.title}>Permisos por módulo</h1>
          <p className={styles.subtitle}>
            Elige un usuario y decide qué partes de la plataforma puede usar. Root conserva
            todos los módulos y su fila no se edita.
          </p>
        </div>
        <Link className={styles.backLink} href="/root">
          <HiOutlineArrowLeft aria-hidden />
          Volver al panel
        </Link>
      </header>

      {users.isError && (
        <p className={styles.alertError}>
          No se pudo cargar la lista de usuarios: {users.error.message}
        </p>
      )}

      <div className={styles.toolbar}>
        <Select
          className={styles.select}
          id="access-user"
          label="Usuario"
          onChange={event => setSelectedId(Number(event.target.value))}
          options={(users.data ?? []).map(user => ({
            value: String(user.id),
            label: `${user.email} · ${user.role}`,
          }))}
          value={selectedId?.toString() ?? ''}
        />
        {selectedUser && <span className={styles.roleBadge}>{selectedUser.role}</span>}
      </div>

      {isRootUser && (
        <p className={styles.note}>
          Root tiene todos los módulos por definición: aquí solo se consultan. Para cambiar
          permisos, elige otro usuario.
        </p>
      )}

      {access.isLoading && <p className={styles.loading}>Cargando la matriz…</p>}

      {access.data && (
        <ul className={styles.matrix}>
          {access.data.modules.map(entry => {
            const current = draft[entry.id] ?? entry.level;
            return (
              <li className={styles.moduleCard} key={entry.id}>
                <div className={styles.moduleText}>
                  <span className={styles.moduleName}>{entry.name}</span>
                  <span className={styles.moduleDescription}>{entry.description}</span>
                </div>

                {entry.delegable ? (
                  <SegmentedControl
                    disabled={isRootUser}
                    hideLabel
                    label={`Nivel de ${entry.name}${isRootUser ? ' (solo lectura)' : ''}`}
                    name={`access-${entry.id}`}
                    onChange={level => setDraft(previous => ({ ...previous, [entry.id]: level }))}
                    options={MODULE_ACCESS_LEVELS.map(level => ({
                      value: level,
                      label: MODULE_ACCESS_LABEL[level],
                    }))}
                    size="sm"
                    value={current}
                  />
                ) : (
                  <span className={styles.locked}>Solo root</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <footer className={styles.actions}>
        <div className={styles.status}>
          {save.isError && (
            <p className={styles.alertError}>No se pudo guardar: {save.error.message}</p>
          )}
          {save.isSuccess && !isDirty && <p className={styles.alertSuccess}>Permisos guardados.</p>}
          {isDirty && <p className={styles.hint}>Hay cambios sin guardar.</p>}
          {!isDirty && !save.isSuccess && !save.isError && (
            <p className={styles.hint}>Todo guardado.</p>
          )}
        </div>
        <Button
          variant="primary"

          disabled={!isDirty || isRootUser || save.isPending || selectedId === null}
          onClick={handleSave}
        >
          {save.isPending ? 'Guardando…' : 'Guardar permisos'}
        </Button>
      </footer>
    </section>
  );
}
