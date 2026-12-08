import {
  defaultSidebarPreferences,
  sanitizeSidebarPreferences,
} from './sidebar-preferences.policy';

describe('sanitizeSidebarPreferences', () => {
  it('devuelve defaults ante entrada nula o no-objeto', () => {
    expect(sanitizeSidebarPreferences(null)).toEqual(
      defaultSidebarPreferences(),
    );
    expect(sanitizeSidebarPreferences(undefined)).toEqual(
      defaultSidebarPreferences(),
    );
  });

  it('acepta una posición válida y conserva el resto saneado', () => {
    expect(
      sanitizeSidebarPreferences({
        position: 'right',
        linkOrder: ['/manager', '/root'],
        hidden: true,
        collapsedGroups: ['plataforma'],
      }),
    ).toEqual({
      position: 'right',
      linkOrder: ['/manager', '/root'],
      hidden: true,
      collapsedGroups: ['plataforma'],
    });
  });

  it('la posición inválida cae a left sin tocar lo demás', () => {
    const out = sanitizeSidebarPreferences({ position: 'diagonal' });
    expect(out.position).toBe('left');
  });

  it('linkOrder solo acepta hrefs internos únicos (máx. 100)', () => {
    const out = sanitizeSidebarPreferences({
      linkOrder: [
        '/manager',
        'https://evil.test',
        'javascript:alert(1)',
        '/manager',
        42,
      ],
    });
    expect(out.linkOrder).toEqual(['/manager']);
  });

  it('hidden solo es true con booleano true (strings no cuelan)', () => {
    expect(sanitizeSidebarPreferences({ hidden: 'true' }).hidden).toBe(false);
    expect(sanitizeSidebarPreferences({ hidden: 1 }).hidden).toBe(false);
  });

  it('collapsedGroups descarta no-strings, vacíos y duplicados', () => {
    const out = sanitizeSidebarPreferences({
      collapsedGroups: ['a', '', 'a', 7, 'b'],
    });
    expect(out.collapsedGroups).toEqual(['a', 'b']);
  });
});
