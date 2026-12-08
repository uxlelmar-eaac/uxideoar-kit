import { SecretCipher } from './secret-cipher';

const KEY = 'clave-de-pruebas-suficientemente-larga';

describe('SecretCipher', () => {
  it('round-trips a secret', () => {
    const cipher = new SecretCipher(KEY);
    const payload = cipher.encrypt('xai-clave-secreta-123');
    expect(payload.startsWith('v1:')).toBe(true);
    expect(payload).not.toContain('xai-clave-secreta-123');
    expect(cipher.decrypt(payload)).toBe('xai-clave-secreta-123');
  });

  it('never produces the same ciphertext twice', () => {
    const cipher = new SecretCipher(KEY);
    expect(cipher.encrypt('misma-llave')).not.toBe(cipher.encrypt('misma-llave'));
  });

  it('refuses to open a tampered payload', () => {
    const cipher = new SecretCipher(KEY);
    const [version, iv, tag, data] = cipher.encrypt('secreto').split(':');
    const tampered = [version, iv, tag, Buffer.from('otro-texto').toString('base64')].join(':');
    expect(() => cipher.decrypt(tampered)).toThrow();
    expect(data).toBeDefined();
  });

  it('reports itself as unconfigured without a usable key', () => {
    const cipher = new SecretCipher('');
    expect(cipher.isConfigured).toBe(false);
    expect(() => cipher.encrypt('x')).toThrow(/AI_SECRET_KEY/);
  });
});
