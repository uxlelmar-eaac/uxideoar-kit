import { ConflictException, NotFoundException } from '@nestjs/common';
import type { UsersRepository } from '../../infrastructure/users.repository';
import { UpdateOwnProfileUseCase } from './update-own-profile.use-case';

type RepoDouble = {
  findById: jest.Mock;
  existsByEmailIncludingDeleted: jest.Mock;
  updateUser: jest.Mock;
};

function makeRepo(current: unknown, taken = false): RepoDouble {
  return {
    findById: jest.fn().mockResolvedValue(current),
    existsByEmailIncludingDeleted: jest.fn().mockResolvedValue(taken),
    updateUser: jest.fn().mockResolvedValue({ id: 1 }),
  };
}

const useCaseFor = (repo: RepoDouble) =>
  new UpdateOwnProfileUseCase(repo as unknown as UsersRepository);

const CURRENT = { id: 1, email: 'yo@empresa.com', username: 'yo' };

describe('UpdateOwnProfileUseCase', () => {
  it('actualiza nombre y username sin tocar el email', async () => {
    const repo = makeRepo(CURRENT);
    await useCaseFor(repo).execute(1, { username: 'nuevo', name: 'Nuevo' });

    expect(repo.updateUser).toHaveBeenCalledWith(1, {
      username: 'nuevo',
      name: 'Nuevo',
      email: undefined,
      isEmailVerified: undefined,
    });
    expect(repo.existsByEmailIncludingDeleted).not.toHaveBeenCalled();
  });

  it('nunca deja pasar role, plan ni passwordHash al repositorio', async () => {
    const repo = makeRepo(CURRENT);
    await useCaseFor(repo).execute(1, {
      name: 'Nuevo',
      // Campos que el ValidationPipe rechazaría; aun así el use-case no los
      // reenvía: la proyección de escritura es explícita.
      ...({ role: 'ROOT', plan: 'pro_anual', passwordHash: 'x' } as object),
    });

    const written = (repo.updateUser.mock.calls as unknown[][])[0][1] as Record<
      string,
      unknown
    >;
    expect(Object.keys(written).sort()).toEqual([
      'email',
      'isEmailVerified',
      'name',
      'username',
    ]);
  });

  it('normaliza el email nuevo antes de comprobarlo y guardarlo', async () => {
    const repo = makeRepo(CURRENT);
    await useCaseFor(repo).execute(1, { email: '  NUEVO@Empresa.COM ' });

    expect(repo.existsByEmailIncludingDeleted).toHaveBeenCalledWith(
      'nuevo@empresa.com',
    );
    expect((repo.updateUser.mock.calls as unknown[][])[0][1]).toMatchObject({
      email: 'nuevo@empresa.com',
    });
  });

  it('cambiar de email INVALIDA la verificación previa', async () => {
    const repo = makeRepo(CURRENT);
    await useCaseFor(repo).execute(1, { email: 'nuevo@empresa.com' });

    expect((repo.updateUser.mock.calls as unknown[][])[0][1]).toMatchObject({
      isEmailVerified: false,
    });
  });

  it('reenviar el MISMO email no cuenta como cambio (no desverifica)', async () => {
    const repo = makeRepo(CURRENT);
    await useCaseFor(repo).execute(1, { email: 'yo@empresa.com' });

    expect(repo.existsByEmailIncludingDeleted).not.toHaveBeenCalled();
    expect((repo.updateUser.mock.calls as unknown[][])[0][1]).toMatchObject({
      email: undefined,
      isEmailVerified: undefined,
    });
  });

  it('el mismo email con otra capitalización tampoco cuenta como cambio', async () => {
    const repo = makeRepo(CURRENT);
    await useCaseFor(repo).execute(1, { email: 'YO@EMPRESA.COM' });
    expect(repo.existsByEmailIncludingDeleted).not.toHaveBeenCalled();
  });

  it('rechaza con 409 si el email nuevo ya existe (incluidos los borrados)', async () => {
    const repo = makeRepo(CURRENT, true);
    await expect(
      useCaseFor(repo).execute(1, { email: 'ocupado@empresa.com' }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(repo.updateUser).not.toHaveBeenCalled();
  });

  it('rechaza con 404 si el usuario no existe, sin escribir nada', async () => {
    const repo = makeRepo(null);
    await expect(
      useCaseFor(repo).execute(99, { name: 'X' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.updateUser).not.toHaveBeenCalled();
  });

  it('un DTO vacío no rompe: escribe undefined en todos los campos', async () => {
    const repo = makeRepo(CURRENT);
    await expect(useCaseFor(repo).execute(1, {})).resolves.toEqual({ id: 1 });
    expect(repo.updateUser).toHaveBeenCalledWith(1, {
      username: undefined,
      name: undefined,
      email: undefined,
      isEmailVerified: undefined,
    });
  });
});
