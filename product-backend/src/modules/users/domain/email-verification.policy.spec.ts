import {
  MAX_VERIFICATION_ATTEMPTS,
  canUserReceiveVerification,
  generateSixDigitVerificationCode,
  verificationCodeExpiresAt,
} from './email-verification.policy';

describe('email-verification.policy', () => {
  describe('canUserReceiveVerification', () => {
    it('devuelve "missing" si el usuario no existe (no revela si el email existe)', () => {
      expect(canUserReceiveVerification(null)).toBe('missing');
    });

    it('devuelve "deleted" para una cuenta en papelera', () => {
      expect(canUserReceiveVerification({ isDeleted: true })).toBe('deleted');
    });

    it('devuelve "ok" para una cuenta activa', () => {
      expect(canUserReceiveVerification({ isDeleted: false })).toBe('ok');
    });
  });

  describe('MAX_VERIFICATION_ATTEMPTS', () => {
    it('limita a 5 los intentos por código (anti fuerza bruta sobre 10^6)', () => {
      expect(MAX_VERIFICATION_ATTEMPTS).toBe(5);
    });
  });

  describe('generateSixDigitVerificationCode', () => {
    it('produce siempre exactamente 6 dígitos', () => {
      for (let i = 0; i < 500; i++) {
        expect(generateSixDigitVerificationCode()).toMatch(/^\d{6}$/);
      }
    });

    it('nunca genera un código con ceros a la izquierda (rango 100000-999999)', () => {
      for (let i = 0; i < 500; i++) {
        const code = Number(generateSixDigitVerificationCode());
        expect(code).toBeGreaterThanOrEqual(100000);
        expect(code).toBeLessThanOrEqual(999999);
      }
    });

    it('no es determinista: 200 muestras producen más de un valor distinto', () => {
      const seen = new Set(
        Array.from({ length: 200 }, () => generateSixDigitVerificationCode()),
      );
      expect(seen.size).toBeGreaterThan(1);
    });
  });

  describe('verificationCodeExpiresAt', () => {
    it('caduca exactamente a los N minutos del instante dado', () => {
      const now = Date.UTC(2026, 0, 1, 12, 0, 0);
      expect(verificationCodeExpiresAt(15, now).toISOString()).toBe(
        new Date(now + 15 * 60_000).toISOString(),
      );
    });

    it('usa Date.now() cuando no se le pasa un instante', () => {
      const now = Date.UTC(2026, 0, 1, 12, 0, 0);
      jest.spyOn(Date, 'now').mockReturnValue(now);
      try {
        expect(verificationCodeExpiresAt(10).getTime()).toBe(now + 600_000);
      } finally {
        jest.restoreAllMocks();
      }
    });

    it('un código de 0 minutos ya está caducado respecto a su propio instante', () => {
      const now = Date.UTC(2026, 0, 1, 12, 0, 0);
      expect(verificationCodeExpiresAt(0, now).getTime()).toBe(now);
      expect(verificationCodeExpiresAt(0, now).getTime()).not.toBeGreaterThan(
        now,
      );
    });

    it('admite fracciones de minuto sin perder precisión', () => {
      const now = 0;
      expect(verificationCodeExpiresAt(0.5, now).getTime()).toBe(30_000);
    });
  });
});
