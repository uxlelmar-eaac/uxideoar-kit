import { RootNotificationsIntegration } from './notifications.integration';

describe('RootNotificationsIntegration.sendAccessInvitation', () => {
  const params = { to: 'ana@example.com', name: 'Ana', temporaryPassword: 'Temp1!Aa' };
  const previousHost = process.env.SMTP_HOST;
  let sender: { sendEmailVerificationCode: jest.Mock; sendAccessInvitation: jest.Mock };

  beforeEach(() => {
    sender = { sendEmailVerificationCode: jest.fn(), sendAccessInvitation: jest.fn() };
    process.env.SMTP_HOST = 'smtp.example.com';
  });

  afterAll(() => {
    if (previousHost === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = previousHost;
  });

  it('sends the email and reports it', async () => {
    const integration = new RootNotificationsIntegration(sender);

    await expect(integration.sendAccessInvitation(params)).resolves.toBe(true);
    expect(sender.sendAccessInvitation).toHaveBeenCalledWith(params);
  });

  it('skips sending when SMTP is not configured', async () => {
    delete process.env.SMTP_HOST;
    const integration = new RootNotificationsIntegration(sender);

    await expect(integration.sendAccessInvitation(params)).resolves.toBe(false);
    expect(sender.sendAccessInvitation).not.toHaveBeenCalled();
  });

  it('reports false instead of throwing when the send fails', async () => {
    sender.sendAccessInvitation.mockRejectedValue(new Error('connection refused'));
    const integration = new RootNotificationsIntegration(sender);

    await expect(integration.sendAccessInvitation(params)).resolves.toBe(false);
  });
});
