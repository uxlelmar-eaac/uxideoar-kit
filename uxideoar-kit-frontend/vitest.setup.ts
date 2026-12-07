/**
 * Arranque común de la suite de tests del panel del Kit.
 * - Matchers de jest-dom en el `expect` de Vitest.
 * - DOM limpio entre tests (los modales usan portal).
 * - jsdom no implementa `matchMedia`: shim mínimo para los componentes.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

beforeEach(() => {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  }
});

afterEach(() => {
  cleanup();
});
