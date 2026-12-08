import { describe, expect, it } from 'vitest';
import { sourceFileProblem } from './sourceFiles';

describe('source files', () => {
  it('takes PDFs and text within their limits', () => {
    expect(sourceFileProblem({ name: 'Guia.PDF', size: 2_000_000 })).toBeNull();
    expect(sourceFileProblem({ name: 'notas.md', size: 10 })).toBeNull();
  });

  it('refuses big or unknown files', () => {
    expect(sourceFileProblem({ name: 'a.pdf', size: 11 * 1024 * 1024 })).toMatch(/10 MB/);
    expect(sourceFileProblem({ name: 'a.txt', size: 2 * 1024 * 1024 })).toMatch(/1 MB/);
    expect(sourceFileProblem({ name: 'a.docx', size: 10 })).toMatch(/PDF/);
  });
});
