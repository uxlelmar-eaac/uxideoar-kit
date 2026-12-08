'use client';

import { describeApiError } from '@/common/api/ApiError';
import { Button, Input } from '@/common/ui';
import React, { useEffect, useState } from 'react';
import styles from '../../styles/ProfileForm.module.css';
import { usePatchUserProfileMutation } from '../../hooks/useManagerProfileMutations';

interface ProfileData {
  username: string;
  name: string;
  email: string;
}

interface ProfileFormProps {
  user?: Partial<ProfileData>;
}

/**
 * Datos de la propia cuenta.
 *
 * `PATCH /users/me` identifica al usuario por el JWT: este formulario ya no
 * envía ningún `userId` ni necesita comprobar que lo tiene.
 */
const ProfileForm: React.FC<ProfileFormProps> = ({ user }) => {
  const [profile, setProfile] = useState<ProfileData>({
    username: user?.username || '',
    name: user?.name || '',
    email: user?.email || '',
  });
  const [editing, setEditing] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const patchMutation = usePatchUserProfileMutation();

  useEffect(() => {
    if (editing || !user) return;
    setProfile({
      username: user.username || '',
      name: user.name || '',
      email: user.email || '',
    });
  }, [user, editing]);

  const isDirty =
    profile.username !== (user?.username || '') ||
    profile.name !== (user?.name || '') ||
    profile.email !== (user?.email || '');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setProfile({ ...profile, [e.target.name]: e.target.value });
  };

  const handleEdit = () => setEditing(true);
  const handleCancel = () => {
    setEditing(false);
    setProfile({
      username: user?.username || '',
      name: user?.name || '',
      email: user?.email || '',
    });
    setError('');
    setSuccess('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.username.trim() || !profile.name.trim() || !profile.email.trim()) {
      setError('El nombre de usuario, el nombre y el correo no pueden estar vacíos.');
      return;
    }
    if (!isDirty) {
      setSuccess('No hay cambios para guardar.');
      return;
    }
    setError('');
    setSuccess('');
    try {
      await patchMutation.mutateAsync({
        username: profile.username,
        name: profile.name,
        email: profile.email,
      });
      setSuccess('Perfil actualizado correctamente.');
      setEditing(false);
    } catch (err: unknown) {
      setError(describeApiError(err, 'Error al actualizar el perfil.'));
    }
  };

  return (
    <form className={styles.container} onSubmit={handleSave} aria-labelledby="profile-form-title">
      <h3 id="profile-form-title" className={styles.formTitle}>
        Datos de la cuenta
      </h3>

      <Input
        label="Nombre de usuario"
        name="username"
        id="profile-username"
        value={profile.username}
        onChange={handleChange}
        disabled={!editing}
        autoComplete="username"
      />
      <Input
        label="Nombre"
        name="name"
        id="profile-name"
        value={profile.name}
        onChange={handleChange}
        disabled={!editing}
        autoComplete="name"
      />
      <Input
        label="Correo electrónico"
        name="email"
        id="profile-email"
        type="email"
        value={profile.email}
        onChange={handleChange}
        disabled={!editing}
        autoComplete="email"
      />

      {/* Región viva: los lectores de pantalla anuncian el resultado del envío. */}
      <div aria-live="polite">
        {error && <p className={styles.error}>{error}</p>}
        {success && <p className={styles.success}>{success}</p>}
      </div>

      <div className={styles.actions}>
        {editing ? (
          <>
            <Button type="submit" loading={patchMutation.isPending} loadingLabel="Guardando…">
              Guardar
            </Button>
            <Button variant="ghost" onClick={handleCancel} disabled={patchMutation.isPending}>
              Cancelar
            </Button>
          </>
        ) : (
          <Button onClick={handleEdit}>Editar perfil</Button>
        )}
      </div>
    </form>
  );
};

export default ProfileForm;
