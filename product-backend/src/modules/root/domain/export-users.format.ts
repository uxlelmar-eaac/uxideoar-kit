export const ROOT_USER_EXPORT_HEADERS = [
  'id',
  'uuid',
  'email',
  'username',
  'name',
  'role',
  'plan',
  'isEmailVerified',
  'createdAt',
] as const;

export type RootUserExportHeader = (typeof ROOT_USER_EXPORT_HEADERS)[number];

/** Campos que deben ir entrecomillados según RFC 4180: coma, comilla, CR o LF. */
const NEEDS_QUOTING = /[",\r\n]/;

export function buildUsersCsvContent(
  users: Record<string, unknown>[],
  headers: readonly string[],
): string {
  const rows = users.map((u: Record<string, unknown>) =>
    headers
      .map(h => {
        const v = u[h];
        let s: string;
        if (v == null) s = '';
        else if (typeof v === 'string') s = v;
        else if (typeof v === 'number' || typeof v === 'boolean') s = String(v);
        else s = JSON.stringify(v);
        // RFC 4180: hay que entrecomillar también los saltos de línea. Sin
        // ellos, un `name`/`username` con `\n` (solo validado con @IsString +
        // @Length) partía la fila e INYECTABA filas arbitrarias en el CSV que
        // descarga el ROOT.
        return NEEDS_QUOTING.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      })
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}
