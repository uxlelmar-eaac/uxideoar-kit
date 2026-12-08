import { RootUsersUsecase } from './root.users.usecase';

describe('RootUsersUsecase.createUser', () => {
  const build = (sent = true) => {
    const usersIntegration = { createUser: jest.fn(async (dto) => ({ id: 9, email: dto.email })) };
    const notifications = { sendAccessInvitation: jest.fn(async () => sent) };
    const audit = { audit: jest.fn() };
    const usecase = new RootUsersUsecase(
      usersIntegration as never,
      {} as never,
      audit as never,
      notifications as never,
    );
    return { usecase, usersIntegration, notifications };
  };

  it('emails the access with the plain temporary password and stores only its hash', async () => {
    const { usecase, usersIntegration, notifications } = build();

    const created = await usecase.createUser({
      email: 'ana@example.com',
      name: 'Ana',
      passwordHash: 'Temp1!Aa',
      role: 'CLIENT',
    } as never);

    expect(created).toMatchObject({ id: 9, accessEmailSent: true });
    expect(notifications.sendAccessInvitation).toHaveBeenCalledWith({
      to: 'ana@example.com',
      name: 'Ana',
      temporaryPassword: 'Temp1!Aa',
    });
    const stored = usersIntegration.createUser.mock.calls[0][0].passwordHash;
    expect(stored).not.toBe('Temp1!Aa');
    expect(stored).toMatch(/^\$2[aby]\$/);
  });

  it('still creates the user when the email cannot be sent', async () => {
    const { usecase } = build(false);

    await expect(
      usecase.createUser({ email: 'ana@example.com', passwordHash: 'Temp1!Aa' } as never),
    ).resolves.toMatchObject({ id: 9, accessEmailSent: false });
  });

  it('sends nothing when the password arrives already hashed', async () => {
    const { usecase, notifications } = build();
    const hash = '$2b$12$abcdefghijklmnopqrstuuJ3E6b8zPq9Yt0R1vV2xW3yZ4a5B6c7D';

    const created = await usecase.createUser({ email: 'ana@example.com', passwordHash: hash } as never);

    expect(created).toMatchObject({ accessEmailSent: false });
    expect(notifications.sendAccessInvitation).not.toHaveBeenCalled();
  });
});
