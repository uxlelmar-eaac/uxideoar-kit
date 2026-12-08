import * as bcrypt from 'bcrypt';
import { AccountLockedError } from '../../domain/account-locked.error';
import { ValidateCredentialsUseCase } from './validate-credentials.use-case';

const PASSWORD = 'clave-secreta';
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

const userWith = (overrides: Record<string, unknown> = {}) => ({
  id: 7,
  email: 'sur@test.local',
  role: 'ROOT',
  passwordHash,
  failedLoginAttempts: 0,
  lockedUntil: null as Date | null,
  ...overrides,
});

const useCaseFor = (user: unknown) => {
  const integration = {
    findByEmailForCredentials: jest.fn().mockResolvedValue(user),
    registerFailedLogin: jest.fn().mockResolvedValue(undefined),
    resetLoginLock: jest.fn().mockResolvedValue(undefined),
  };
  return { useCase: new ValidateCredentialsUseCase(integration as never), integration };
};

describe('ValidateCredentialsUseCase', () => {
  it('acepta la contraseña correcta de una cuenta libre', async () => {
    const { useCase } = useCaseFor(userWith());
    const result = await useCase.execute('sur@test.local', PASSWORD);
    expect(result?.id).toBe(7);
  });

  it('cuenta el intento fallido y devuelve null', async () => {
    const { useCase, integration } = useCaseFor(userWith());
    await expect(useCase.execute('sur@test.local', 'otra-clave')).resolves.toBeNull();
    expect(integration.registerFailedLogin).toHaveBeenCalledWith(7, 5, 15 * 60 * 1000);
  });

  it('con contraseña correcta y bloqueo vigente lanza AccountLockedError', async () => {
    const until = new Date(Date.now() + 11 * 60_000);
    const { useCase } = useCaseFor(userWith({ lockedUntil: until, failedLoginAttempts: 5 }));
    await expect(useCase.execute('sur@test.local', PASSWORD)).rejects.toBeInstanceOf(
      AccountLockedError,
    );
    await expect(useCase.execute('sur@test.local', PASSWORD)).rejects.toThrow(/11 minuto/);
  });

  it('con contraseña incorrecta y bloqueo vigente no revela el bloqueo', async () => {
    const until = new Date(Date.now() + 5 * 60_000);
    const { useCase } = useCaseFor(userWith({ lockedUntil: until, failedLoginAttempts: 5 }));
    await expect(useCase.execute('sur@test.local', 'otra-clave')).resolves.toBeNull();
  });

  it('un bloqueo ya vencido se limpia y deja entrar', async () => {
    const past = new Date(Date.now() - 60_000);
    const { useCase, integration } = useCaseFor(
      userWith({ lockedUntil: past, failedLoginAttempts: 5 }),
    );
    await expect(useCase.execute('sur@test.local', PASSWORD)).resolves.toMatchObject({ id: 7 });
    expect(integration.resetLoginLock).toHaveBeenCalledWith(7);
  });

  it('un email inexistente devuelve null sin tocar contadores', async () => {
    const { useCase, integration } = useCaseFor(null);
    await expect(useCase.execute('nadie@test.local', PASSWORD)).resolves.toBeNull();
    expect(integration.registerFailedLogin).not.toHaveBeenCalled();
  });
});
