import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Configuración de la suite de tests del frontend.
 *
 * El alias `@/` replica el `paths` de `tsconfig.json` para que los tests
 * importen exactamente igual que la aplicación (`@/common/...`).
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    // `restoreMocks` deja los espías limpios entre tests sin depender de que
    // cada suite se acuerde de hacerlo.
    restoreMocks: true,
    clearMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      // El reporter `text` omite las filas al 100 % en todas las métricas, así
      // que contrast.ts, primitives.ts y middleware.ts no aparecen en la tabla
      // aunque sí cuentan en el total.
      include: [
        'src/common/api/**/*.ts',
        'src/common/core/access/**/*.ts',
        'src/common/theme/contrast.ts',
        'src/common/theme/primitives.ts',
        'src/common/ui/Modal.tsx',
        'src/middleware.ts',
      ],
      exclude: ['**/*.d.ts', '**/index.ts', '**/*.test.*', '**/*.spec.*'],
      // Trinquete: valores reales de hoy con un margen pequeño. Solo pueden
      // subir, nunca bajarse para hacer pasar un cambio.
      thresholds: {
        statements: 83,
        branches: 80,
        lines: 82,
        functions: 76,
      },
    },
  },
});
