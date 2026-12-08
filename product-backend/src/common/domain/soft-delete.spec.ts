import {
  buildPendingPurgeData,
  buildRestoreData,
  buildTrashData,
  canHardPurge,
  isPendingPurge,
  isTrashed,
} from './soft-delete';

describe('soft-delete — etapa 1: papelera (buildTrashData)', () => {
  it('marca la fila como borrada en la etapa TRASHED', () => {
    const data = buildTrashData();
    expect(data.isDeleted).toBe(true);
    expect(data.deletionStage).toBe('TRASHED');
  });

  it('sella el instante del borrado', () => {
    const before = Date.now();
    const data = buildTrashData();
    const after = Date.now();

    expect(data.deletedAt).toBeInstanceOf(Date);
    const at = (data.deletedAt as Date).getTime();
    expect(at).toBeGreaterThanOrEqual(before);
    expect(at).toBeLessThanOrEqual(after);
  });

  it('registra el actor y el motivo para la traza de auditoría', () => {
    const data = buildTrashData({ actorId: 42, reason: 'solicitud RGPD' });
    expect(data.deletedBy).toBe(42);
    expect(data.deleteReason).toBe('solicitud RGPD');
  });

  it('sin actor ni motivo escribe null explícito (no deja el valor anterior)', () => {
    const data = buildTrashData();
    expect(data.deletedBy).toBeNull();
    expect(data.deleteReason).toBeNull();
  });

  it('desverifica el email: una cuenta en papelera no sigue verificada', () => {
    expect(buildTrashData().isEmailVerified).toBe(false);
  });

  it('NUNCA toca la contraseña ni ningún material sensible', () => {
    const keys = Object.keys(buildTrashData());
    expect(keys).not.toContain('passwordHash');
    expect(keys).not.toContain('email');
  });
});

describe('soft-delete — etapa 2: purga pendiente (buildPendingPurgeData)', () => {
  it('avanza a PENDING_PURGE manteniendo isDeleted', () => {
    const data = buildPendingPurgeData();
    expect(data.isDeleted).toBe(true);
    expect(data.deletionStage).toBe('PENDING_PURGE');
  });

  it('sella el instante y el actor de la solicitud de purga', () => {
    const data = buildPendingPurgeData({ actorId: 1 });
    expect(data.purgeRequestedAt).toBeInstanceOf(Date);
    expect(data.purgeRequestedBy).toBe(1);
  });

  it('sin actor deja purgeRequestedBy en null', () => {
    expect(buildPendingPurgeData().purgeRequestedBy).toBeNull();
  });

  it('solo sobrescribe deleteReason si se aporta uno nuevo', () => {
    expect(buildPendingPurgeData()).not.toHaveProperty('deleteReason');
    expect(
      buildPendingPurgeData({ reason: 'retención vencida' }).deleteReason,
    ).toBe('retención vencida');
  });

  it('no toca deletedAt/deletedBy: la traza del borrado original se conserva', () => {
    const data = buildPendingPurgeData({ actorId: 1, reason: 'x' });
    expect(data).not.toHaveProperty('deletedAt');
    expect(data).not.toHaveProperty('deletedBy');
  });
});

describe('soft-delete — restauración (buildRestoreData)', () => {
  it('devuelve la fila al estado NONE y limpia TODOS los campos de borrado', () => {
    expect(buildRestoreData()).toEqual({
      isDeleted: false,
      deletionStage: 'NONE',
      deletedAt: null,
      deletedBy: null,
      deleteReason: null,
      purgeRequestedAt: null,
      purgeRequestedBy: null,
    });
  });

  it('no vuelve a marcar el email como verificado (lo desverificó el borrado)', () => {
    expect(buildRestoreData()).not.toHaveProperty('isEmailVerified');
  });

  it('limpia exactamente los campos que escriben las dos etapas de borrado', () => {
    const restored = Object.keys(buildRestoreData());
    const dirtied = new Set([
      ...Object.keys(buildTrashData({ actorId: 1, reason: 'x' })),
      ...Object.keys(buildPendingPurgeData({ actorId: 1, reason: 'x' })),
    ]);
    dirtied.delete('isEmailVerified');
    dirtied.delete('deleteReason');

    for (const key of dirtied) {
      expect(restored).toContain(key);
    }
  });
});

describe('soft-delete — predicados de etapa', () => {
  it('isTrashed solo es cierto en TRASHED', () => {
    expect(isTrashed({ deletionStage: 'TRASHED' })).toBe(true);
    expect(isTrashed({ deletionStage: 'PENDING_PURGE' })).toBe(false);
    expect(isTrashed({ deletionStage: 'NONE' })).toBe(false);
  });

  it('isPendingPurge solo es cierto en PENDING_PURGE', () => {
    expect(isPendingPurge({ deletionStage: 'PENDING_PURGE' })).toBe(true);
    expect(isPendingPurge({ deletionStage: 'TRASHED' })).toBe(false);
    expect(isPendingPurge({ deletionStage: 'NONE' })).toBe(false);
  });

  describe('canHardPurge — el borrado físico exige haber pasado por la etapa 2', () => {
    it('permite purgar lo que ya está marcado para purga', () => {
      expect(canHardPurge({ deletionStage: 'PENDING_PURGE' })).toBe(true);
    });

    it('NO permite purgar directamente desde la papelera', () => {
      expect(canHardPurge({ deletionStage: 'TRASHED' })).toBe(false);
    });

    it('NO permite purgar un usuario activo', () => {
      expect(canHardPurge({ deletionStage: 'NONE' })).toBe(false);
    });
  });
});

describe('soft-delete — máquina de estados completa', () => {
  it('NONE → TRASHED → PENDING_PURGE → purgable, y restore vuelve a NONE', () => {
    const trashed = buildTrashData({ actorId: 1 });
    expect(
      isTrashed({ deletionStage: trashed.deletionStage as 'TRASHED' }),
    ).toBe(true);
    expect(
      canHardPurge({ deletionStage: trashed.deletionStage as 'TRASHED' }),
    ).toBe(false);

    const pending = buildPendingPurgeData({ actorId: 1 });
    expect(
      canHardPurge({
        deletionStage: pending.deletionStage as 'PENDING_PURGE',
      }),
    ).toBe(true);

    const restored = buildRestoreData();
    expect(restored.deletionStage).toBe('NONE');
    expect(
      canHardPurge({ deletionStage: restored.deletionStage as 'NONE' }),
    ).toBe(false);
  });
});
