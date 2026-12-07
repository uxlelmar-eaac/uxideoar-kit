/**
 * Parser/serializer de `.env` en TypeScript puro (sin dependencias). Conserva
 * el orden de las claves para que el archivo regenerado sea estable y legible.
 */

/** Línea `CLAVE=valor`; ignora comentarios y líneas en blanco. */
export const parseDotEnv = (text: string): Record<string, string> => {
  const record: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const equals = line.indexOf('=');
    if (equals <= 0) continue;
    const key = line.slice(0, equals).trim();
    let value = line.slice(equals + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) record[key] = value;
  }
  return record;
};

/** Serializa un registro a formato `.env` con comentarios por sección. */
export const serializeDotEnv = (record: Record<string, string>): string =>
  Object.entries(record)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
