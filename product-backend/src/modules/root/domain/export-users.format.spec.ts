import {
  ROOT_USER_EXPORT_HEADERS,
  buildUsersCsvContent,
} from './export-users.format';

const HEADERS = [...ROOT_USER_EXPORT_HEADERS];

/** Parte el CSV en filas lógicas respetando las comillas (parser mínimo RFC 4180). */
function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (inQuotes) {
      if (char === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += char;
      continue;
    }
    if (char === '"') inQuotes = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  row.push(field);
  rows.push(row);
  return rows;
}

describe('ROOT_USER_EXPORT_HEADERS', () => {
  it('no exporta ningún campo sensible', () => {
    for (const forbidden of [
      'passwordHash',
      'emailToken',
      'failedLoginAttempts',
      'lockedUntil',
    ]) {
      expect(ROOT_USER_EXPORT_HEADERS).not.toContain(forbidden);
    }
  });
});

describe('buildUsersCsvContent', () => {
  it('emite la fila de cabeceras aunque no haya usuarios', () => {
    expect(buildUsersCsvContent([], HEADERS)).toBe(HEADERS.join(','));
  });

  it('escribe una fila por usuario en el orden de las cabeceras', () => {
    const csv = buildUsersCsvContent(
      [
        { id: 1, email: 'a@b.c', role: 'ROOT', isEmailVerified: true },
        { id: 2, email: 'd@e.f', role: 'GUEST', isEmailVerified: false },
      ],
      ['id', 'email', 'role', 'isEmailVerified'],
    );

    expect(csv.split('\n')).toEqual([
      'id,email,role,isEmailVerified',
      '1,a@b.c,ROOT,true',
      '2,d@e.f,GUEST,false',
    ]);
  });

  it('deja vacías las celdas null/undefined y las columnas ausentes', () => {
    const csv = buildUsersCsvContent(
      [{ id: 1, name: null }],
      ['id', 'name', 'username'],
    );
    expect(csv.split('\n')[1]).toBe('1,,');
  });

  it('entrecomilla los valores con coma y duplica las comillas internas', () => {
    const csv = buildUsersCsvContent(
      [{ name: 'Pérez, Juan', username: 'el "jefe"' }],
      ['name', 'username'],
    );
    expect(csv.split('\n')[1]).toBe('"Pérez, Juan","el ""jefe"""');
  });

  it('serializa objetos y fechas en una sola celda', () => {
    const csv = buildUsersCsvContent(
      [{ createdAt: new Date(Date.UTC(2026, 0, 1)) }],
      ['createdAt'],
    );
    expect(parseCsvRows(csv)[1]).toHaveLength(1);
  });

  describe('regresión: inyección de filas mediante saltos de línea', () => {
    it('un nombre con \\n no puede crear una fila nueva en el export', () => {
      // `name` solo está validado con @IsString + @Length(1,120): un usuario
      // puede guardar un salto de línea y, sin entrecomillado, inyectaría una
      // fila entera en el CSV que descarga el ROOT.
      const csv = buildUsersCsvContent(
        [
          {
            id: 1,
            name: 'Juan\n999,evil@attacker.io,ROOT',
            email: 'juan@empresa.com',
          },
        ],
        ['id', 'name', 'email'],
      );

      const rows = parseCsvRows(csv);
      expect(rows).toHaveLength(2); // cabecera + 1 usuario
      expect(rows[1]).toEqual([
        '1',
        'Juan\n999,evil@attacker.io,ROOT',
        'juan@empresa.com',
      ]);
    });

    it('un retorno de carro \\r tampoco parte la fila', () => {
      const csv = buildUsersCsvContent(
        [{ id: 1, name: 'Juan\r\n999' }],
        ['id', 'name'],
      );
      expect(parseCsvRows(csv)).toHaveLength(2);
    });

    it('el valor con salto de línea queda entrecomillado', () => {
      const csv = buildUsersCsvContent([{ name: 'a\nb' }], ['name']);
      expect(csv.split('\n')[1]).toBe('"a');
      expect(csv).toBe('name\n"a\nb"');
    });
  });
});
