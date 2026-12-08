/**
 * Declaraciones de módulos no-TypeScript.
 *
 * Next declara `*.module.css` (CSS Modules) pero NO las hojas globales, y
 * TypeScript exige una declaración explícita para los imports de efecto
 * secundario (`import '@/common/styles/globals.css'` → TS2882).
 *
 * El patrón `*.module.css` de Next es más específico que este, así que los CSS
 * Modules siguen tipados como `{ readonly [key: string]: string }`.
 */
declare module '*.css';
