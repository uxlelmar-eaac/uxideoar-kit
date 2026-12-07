import {
  generateHexSecret,
  generateSidecarToken,
  generateStrongRootPassword,
} from './secret-generator';

/** Regex canónica del backend de producto (root-seed.rules.ts). */
const ROOT_PASSWORD_RULES =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/;

describe('secret-generator', () => {
  it('genera secretos hex de la longitud pedida', () => {
    expect(generateHexSecret()).toMatch(/^[0-9a-f]{64}$/);
    expect(generateHexSecret(24)).toMatch(/^[0-9a-f]{48}$/);
  });

  it('genera secretos distintos en cada llamada', () => {
    const seen = new Set(Array.from({ length: 20 }, () => generateHexSecret()));
    expect(seen.size).toBe(20);
  });

  it('el token de sidecar supera el mínimo de 24 caracteres', () => {
    expect(generateSidecarToken()).toMatch(/^[0-9a-f]{48}$/);
  });

  it('la contraseña del ROOT cumple la regex exacta del backend', () => {
    for (let i = 0; i < 50; i++) {
      const password = generateStrongRootPassword();
      expect(password).toHaveLength(20);
      expect(password).toMatch(ROOT_PASSWORD_RULES);
    }
  });

  it('la contraseña del ROOT garantiza las cuatro clases por construcción', () => {
    for (let i = 0; i < 50; i++) {
      const password = generateStrongRootPassword();
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/\d/);
      expect(password).toMatch(/[!@#$%^&*_\-+=]/);
    }
  });
});
