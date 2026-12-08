/**
 * Mapeo de errores de Prisma a campos HTTP.
 *
 * Extraído de `exception-mapping.ts` (R-19): clasificación de
 * `PrismaClientKnownRequestError` por `code` (`P` + 4 dígitos) y de errores del
 * cliente Prisma sin `code`. Nunca expone detalles internos (tablas, SQL,
 * constraints): los códigos desconocidos colapsan a 500 genérico.
 */

/** Resultado del mapeo, antes de añadir los datos de la petición. */
export type ResolvedHttpError = {
  statusCode: number;
  message: string;
  error: string;
  details?: unknown;
};

type PrismaKnownRequestErrorLike = {
  name?: unknown;
  code: string;
  meta?: Record<string, unknown>;
};

/** Códigos de error de Prisma: siempre `P` + dígitos (P1001, P2002, P2025…). */
const PRISMA_ERROR_CODE = /^P\d{4}$/;

/**
 * Detecta `PrismaClientKnownRequestError` por su `name` o por un `code` con
 * formato de código Prisma. NO clasifica como error de BD cualquier objeto con
 * `code` (ese era el bug: un `P2002` acababa en 500 en vez de 409, y errores de
 * Node como `ENOENT` se disfrazaban de errores de base de datos).
 */
export function isPrismaKnownRequestError(
  exception: unknown,
): exception is PrismaKnownRequestErrorLike {
  if (!exception || typeof exception !== 'object') return false;
  const error = exception as Record<string, unknown>;

  if (error.name === 'PrismaClientKnownRequestError') {
    return typeof error.code === 'string';
  }

  return typeof error.code === 'string' && PRISMA_ERROR_CODE.test(error.code);
}

/** Errores de Prisma sin `code` que también deben mapearse de forma controlada. */
export function getPrismaErrorName(exception: unknown): string | undefined {
  if (!exception || typeof exception !== 'object') return undefined;
  const name = (exception as Record<string, unknown>).name;
  return typeof name === 'string' && name.startsWith('PrismaClient')
    ? name
    : undefined;
}

/** Extrae los campos implicados desde `meta.target` (P2002) o `meta.field_name` (P2003). */
function getPrismaMetaFields(
  meta: Record<string, unknown> | undefined,
): string[] {
  if (!meta || typeof meta !== 'object') return [];
  const target = meta.target ?? meta.field_name ?? meta.column_name;
  if (typeof target === 'string') return [target];
  if (Array.isArray(target)) {
    return target.filter((t): t is string => typeof t === 'string');
  }
  return [];
}

export function resolvePrismaKnownRequestError(
  exception: PrismaKnownRequestErrorLike,
): ResolvedHttpError {
  const fields = getPrismaMetaFields(exception.meta);
  const fieldList = fields.join(', ');
  const details = fields.length ? { fields } : null;

  switch (exception.code) {
    // Violación de restricción única (p. ej. email duplicado).
    case 'P2002':
      return {
        statusCode: 409,
        error: 'Conflict',
        message: fieldList
          ? `Ya existe un registro con ese valor en: ${fieldList}`
          : 'Ya existe un registro con esos datos',
        details,
      };

    // P2025: registro requerido no encontrado (update/delete sobre id inexistente).
    // P2001: registro buscado en el `where` no existe.
    case 'P2025':
    case 'P2001':
      return {
        statusCode: 404,
        error: 'Not Found',
        message: 'El registro solicitado no existe',
        details: null,
      };

    // Violación de clave foránea.
    case 'P2003':
      return {
        statusCode: 409,
        error: 'Conflict',
        message: fieldList
          ? `Referencia inválida o registro relacionado en uso: ${fieldList}`
          : 'Referencia inválida o registro relacionado en uso',
        details,
      };

    // Violación de relación requerida (borrar un padre con hijos obligatorios).
    case 'P2014':
      return {
        statusCode: 409,
        error: 'Conflict',
        message:
          'La operación rompería una relación obligatoria entre registros',
        details: null,
      };

    // Valor demasiado largo para la columna.
    case 'P2000':
      return {
        statusCode: 400,
        error: 'Bad Request',
        message: fieldList
          ? `El valor enviado excede la longitud permitida en: ${fieldList}`
          : 'El valor enviado excede la longitud permitida',
        details,
      };

    // Violación de restricción NOT NULL.
    case 'P2011':
      return {
        statusCode: 400,
        error: 'Bad Request',
        message: fieldList
          ? `Falta un campo obligatorio: ${fieldList}`
          : 'Falta un campo obligatorio',
        details,
      };

    // Valor fuera del rango aceptado por la columna.
    case 'P2020':
      return {
        statusCode: 400,
        error: 'Bad Request',
        message: 'Valor fuera del rango permitido',
        details: null,
      };

    // Resto de códigos P: nunca se filtran detalles internos (nombres de tabla,
    // SQL, constraints…). Solo se expone que fue un error de persistencia.
    default:
      return {
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Error interno de base de datos',
        details: null,
      };
  }
}

export function resolvePrismaClientError(name: string): ResolvedHttpError {
  // Errores de validación del propio cliente: la query generada es imposible.
  // El detalle contiene el schema completo → nunca se expone.
  if (name === 'PrismaClientValidationError') {
    return {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Los datos enviados no son válidos para la operación',
      details: null,
    };
  }

  // No se pudo conectar / arrancar el motor: la BD está caída.
  if (
    name === 'PrismaClientInitializationError' ||
    name === 'PrismaClientRustPanicError'
  ) {
    return {
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Base de datos no disponible temporalmente',
      details: null,
    };
  }

  return {
    statusCode: 500,
    error: 'Internal Server Error',
    message: 'Error interno de base de datos',
    details: null,
  };
}
