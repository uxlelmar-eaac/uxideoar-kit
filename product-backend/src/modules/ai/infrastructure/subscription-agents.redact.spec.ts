import { bridgeEnv, redactSecrets } from './subscription-agents';

describe('redactSecrets', () => {
  it.each([
    ['OpenAI key sk-proj-AbCdEf123456 rejected', 'OpenAI key [redacted] rejected'],
    ['xai-0123456789abcdef', '[redacted]'],
    ['token AIzaSyA1234567890abcdefghijk', 'token [redacted]'],
    ['Authorization: Bearer ya29.a0AfH6SM-token', 'Authorization: [redacted]'],
    ['bridge token 0123456789abcdef0123456789abcdef', 'bridge token [redacted]'],
  ])('%s', (raw, expected) => {
    expect(redactSecrets(raw)).toBe(expected);
  });

  it('leaves ordinary messages alone', () => {
    expect(redactSecrets('Claude Code exited with code 1')).toBe('Claude Code exited with code 1');
  });
});

describe('bridgeEnv', () => {
  it('drops database, session and encryption secrets but keeps the rest', () => {
    const env = bridgeEnv(
      {
        PATH: '/usr/bin',
        DATABASE_URL: 'postgres://x',
        JWT_SECRET: 'a',
        JWT_REFRESH_SECRET: 'b',
        AI_SECRET_KEY: 'c',
        GOOGLE_OAUTH_CLIENT_SECRET: 'd',
        SMTP_PASS: 'e',
        UXIDEOAR_BRIDGE_MAX_RUNS: '2',
      },
      'bridge-token',
      '/data/agents',
    );

    expect(env).toEqual({
      PATH: '/usr/bin',
      UXIDEOAR_BRIDGE_MAX_RUNS: '2',
      UXIDEOAR_BRIDGE_TOKEN: 'bridge-token',
      UXIDEOAR_BRIDGE_HOME: '/data/agents',
    });
  });

  it('lets the bridge pick its own home when none is configured', () => {
    expect(bridgeEnv({}, 't')).toEqual({ UXIDEOAR_BRIDGE_TOKEN: 't' });
  });
});
