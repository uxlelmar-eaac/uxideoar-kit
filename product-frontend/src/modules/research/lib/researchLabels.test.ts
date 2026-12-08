import { describe, expect, it } from 'vitest';
import { researchFileContentType } from '../api/research.api';
import { hostOf, researchSubtitle, sourceSubtitle } from './researchLabels';

describe('researchLabels', () => {
  it('describes a research row with its status and counts', () => {
    expect(researchSubtitle({ status: 'READY', sourceCount: 1, projectCount: 0 })).toBe('Lista · 1 fuente');
    expect(researchSubtitle({ status: 'DRAFT', sourceCount: 3, projectCount: 2 })).toBe(
      'Borrador · 3 fuentes · 2 videos',
    );
  });

  it('shows the host, the read state or the error of a source', () => {
    expect(sourceSubtitle({ kind: 'URL', url: 'https://www.example.org/a', status: 'READY', error: null })).toBe(
      'example.org',
    );
    expect(sourceSubtitle({ kind: 'NOTE', url: null, status: 'READY', error: null })).toBe('Nota');
    expect(sourceSubtitle({ kind: 'URL', url: 'https://a.org', status: 'PENDING', error: null })).toBe('Leyendo…');
    expect(sourceSubtitle({ kind: 'URL', url: 'https://a.org', status: 'FAILED', error: 'Error 404' })).toBe(
      'Error 404',
    );
  });

  it('ignores invalid links', () => {
    expect(hostOf('no es un enlace')).toBeNull();
  });

  it('types uploads by extension', () => {
    expect(researchFileContentType({ name: 'Paper.PDF', type: '' })).toBe('application/pdf');
    expect(researchFileContentType({ name: 'notas.md', type: '' })).toBe('text/markdown');
    expect(researchFileContentType({ name: 'datos.txt', type: 'text/plain' })).toBe('text/plain');
  });
});
