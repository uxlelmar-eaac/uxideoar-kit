import { ROOT_VALID_ROLES } from './root-roles';
import {
  isOptionalRoleInvalid,
  isPrimaryRoot,
  isPrimaryRootEmailChangeForbidden,
  isPrimaryRootProtectedDelete,
  isPrimaryRootRoleChangeForbidden,
  isRequiredRoleInvalid,
} from './root-user.policy';

const PRIMARY = 'root@empresa.com';

describe('root-user.policy — validación de rol', () => {
  describe('isOptionalRoleInvalid (PATCH con `role` opcional)', () => {
    it('acepta la ausencia de rol: no se está intentando cambiar', () => {
      expect(isOptionalRoleInvalid(undefined, ROOT_VALID_ROLES)).toBe(false);
      expect(isOptionalRoleInvalid('', ROOT_VALID_ROLES)).toBe(false);
    });

    it.each(ROOT_VALID_ROLES)('acepta el rol conocido %s', role => {
      expect(isOptionalRoleInvalid(role, ROOT_VALID_ROLES)).toBe(false);
    });

    it.each(['SUPERADMIN', 'root', 'Admin', 'DROP TABLE users', '0'])(
      'rechaza el valor desconocido %s',
      role => {
        expect(isOptionalRoleInvalid(role, ROOT_VALID_ROLES)).toBe(true);
      },
    );
  });

  describe('isRequiredRoleInvalid (cambio de rol obligatorio)', () => {
    it('rechaza la ausencia de rol', () => {
      expect(isRequiredRoleInvalid(undefined, ROOT_VALID_ROLES)).toBe(true);
      expect(isRequiredRoleInvalid('', ROOT_VALID_ROLES)).toBe(true);
    });

    it('acepta un rol conocido y rechaza uno desconocido', () => {
      expect(isRequiredRoleInvalid('ADMIN', ROOT_VALID_ROLES)).toBe(false);
      expect(isRequiredRoleInvalid('SUPERADMIN', ROOT_VALID_ROLES)).toBe(true);
    });

    it('respeta la lista que se le pase, no una global', () => {
      expect(isRequiredRoleInvalid('ADMIN', ['ROOT'])).toBe(true);
      expect(isRequiredRoleInvalid('ROOT', ['ROOT'])).toBe(false);
    });
  });
});

describe('root-user.policy — protección del ROOT primario', () => {
  describe('isPrimaryRoot', () => {
    it('identifica al ROOT primario por email exacto', () => {
      expect(isPrimaryRoot({ email: PRIMARY }, PRIMARY)).toBe(true);
    });

    it.each([
      'ROOT@EMPRESA.COM',
      'Root@Empresa.Com',
      '  root@empresa.com  ',
      'rOoT@empresa.COM',
    ])('la comparación es insensible a mayúsculas y espacios: %s', email => {
      expect(isPrimaryRoot({ email }, PRIMARY)).toBe(true);
    });

    it('la insensibilidad también aplica al valor configurado', () => {
      expect(
        isPrimaryRoot({ email: 'root@empresa.com' }, 'ROOT@EMPRESA.COM'),
      ).toBe(true);
    });

    it('no confunde a otro usuario con el ROOT primario', () => {
      expect(isPrimaryRoot({ email: 'otro@empresa.com' }, PRIMARY)).toBe(false);
      expect(
        isPrimaryRoot({ email: 'root@empresa.com.evil.io' }, PRIMARY),
      ).toBe(false);
    });

    it('sin `primaryRootEmail` configurado nadie es ROOT primario (no protege de más)', () => {
      expect(isPrimaryRoot({ email: PRIMARY }, undefined)).toBe(false);
      expect(isPrimaryRoot({ email: PRIMARY }, '')).toBe(false);
    });

    it('un email vacío nunca coincide, ni contra un configurado vacío', () => {
      expect(isPrimaryRoot({ email: '' }, '')).toBe(false);
      expect(isPrimaryRoot({ email: '' }, PRIMARY)).toBe(false);
    });
  });

  describe('isPrimaryRootProtectedDelete', () => {
    it('bloquea el borrado del ROOT primario', () => {
      expect(
        isPrimaryRootProtectedDelete({ role: 'ROOT', email: PRIMARY }, PRIMARY),
      ).toBe(true);
    });

    it('bloquea también si el email llega con otra capitalización', () => {
      expect(
        isPrimaryRootProtectedDelete(
          { role: 'ROOT', email: 'ROOT@EMPRESA.COM' },
          PRIMARY,
        ),
      ).toBe(true);
    });

    it('no bloquea a otros ROOT secundarios', () => {
      expect(
        isPrimaryRootProtectedDelete(
          { role: 'ROOT', email: 'root2@empresa.com' },
          PRIMARY,
        ),
      ).toBe(false);
    });

    it('no bloquea a un usuario con el email primario pero sin rol ROOT', () => {
      expect(
        isPrimaryRootProtectedDelete(
          { role: 'ADMIN', email: PRIMARY },
          PRIMARY,
        ),
      ).toBe(false);
    });

    it('sin configuración de ROOT primario no bloquea nada', () => {
      expect(
        isPrimaryRootProtectedDelete(
          { role: 'ROOT', email: PRIMARY },
          undefined,
        ),
      ).toBe(false);
    });
  });

  describe('isPrimaryRootRoleChangeForbidden', () => {
    it.each(['ADMIN', 'GUEST', 'CLIENT', 'VIEWER'])(
      'prohíbe degradar al ROOT primario a %s',
      role => {
        expect(
          isPrimaryRootRoleChangeForbidden({ email: PRIMARY }, PRIMARY, role),
        ).toBe(true);
      },
    );

    it('permite un "cambio" a ROOT (no-op)', () => {
      expect(
        isPrimaryRootRoleChangeForbidden({ email: PRIMARY }, PRIMARY, 'ROOT'),
      ).toBe(false);
    });

    it('no protege a otros usuarios', () => {
      expect(
        isPrimaryRootRoleChangeForbidden(
          { email: 'otro@empresa.com' },
          PRIMARY,
          'GUEST',
        ),
      ).toBe(false);
    });

    it('la protección no se evade capitalizando el email', () => {
      expect(
        isPrimaryRootRoleChangeForbidden(
          { email: 'ROOT@Empresa.com' },
          PRIMARY,
          'GUEST',
        ),
      ).toBe(true);
    });
  });

  describe('isPrimaryRootEmailChangeForbidden', () => {
    it('prohíbe cambiar el email del ROOT primario (lo desvincularía del seed)', () => {
      expect(
        isPrimaryRootEmailChangeForbidden(
          { email: PRIMARY },
          PRIMARY,
          'nuevo@empresa.com',
        ),
      ).toBe(true);
    });

    it('permite reenviar el mismo email (PATCH idempotente)', () => {
      expect(
        isPrimaryRootEmailChangeForbidden({ email: PRIMARY }, PRIMARY, PRIMARY),
      ).toBe(false);
    });

    it('permite reenviar el mismo email con otra capitalización', () => {
      expect(
        isPrimaryRootEmailChangeForbidden(
          { email: PRIMARY },
          PRIMARY,
          'ROOT@EMPRESA.COM',
        ),
      ).toBe(false);
    });

    it('no aplica si el payload no trae email', () => {
      expect(
        isPrimaryRootEmailChangeForbidden(
          { email: PRIMARY },
          PRIMARY,
          undefined,
        ),
      ).toBe(false);
      expect(
        isPrimaryRootEmailChangeForbidden({ email: PRIMARY }, PRIMARY, ''),
      ).toBe(false);
    });

    it('no restringe el email de usuarios normales', () => {
      expect(
        isPrimaryRootEmailChangeForbidden(
          { email: 'otro@empresa.com' },
          PRIMARY,
          'nuevo@empresa.com',
        ),
      ).toBe(false);
    });

    it('sin `primaryRootEmail` configurado no bloquea', () => {
      expect(
        isPrimaryRootEmailChangeForbidden(
          { email: PRIMARY },
          undefined,
          'nuevo@empresa.com',
        ),
      ).toBe(false);
    });
  });
});
