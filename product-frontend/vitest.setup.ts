/**
 * Arranque común de la suite de tests del frontend.
 *
 * - Registra los matchers de `@testing-library/jest-dom` en `expect` de Vitest
 *   (`toBeInTheDocument`, `toHaveFocus`, …) y su ampliación de tipos.
 * - Limpia el DOM entre tests para que un modal montado en un portal no
 *   sobreviva al siguiente caso.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Valor determinista del backend: `common/config/environment.ts` lo lee al
// importarse, así que debe estar puesto antes de que ningún test lo cargue.
process.env.NEXT_PUBLIC_URL_BACK =
  process.env.NEXT_PUBLIC_URL_BACK ?? 'http://localhost:4005';

/**
 * jsdom no calcula layout, así que `offsetParent` es SIEMPRE null. Cualquier
 * código que use `offsetParent !== null` como test de "elemento visible" (la
 * trampa de foco de `common/ui/Modal`, por ejemplo) vería todo oculto y sería
 * intestable. Este shim lo aproxima con la cadena de padres: un elemento
 * desconectado del documento o con `display: none` sigue dando null.
 */
Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
  configurable: true,
  get(this: HTMLElement): Element | null {
    for (
      let node = this.parentElement;
      node;
      node = node.parentElement
    ) {
      if (window.getComputedStyle(node).display === 'none') return null;
      if (node === document.body) return node;
    }
    return null;
  },
});

beforeEach(() => {
  // jsdom no implementa estas APIs y varios componentes de UI las usan.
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
