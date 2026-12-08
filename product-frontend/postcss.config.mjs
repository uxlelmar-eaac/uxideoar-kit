/**
 * Pipeline PostCSS.
 *
 * - @csstools/postcss-global-data expone las @custom-media de
 *   src/common/styles/media.css a TODOS los archivos CSS (incluidos los
 *   *.module.css), que de otro modo solo verían las de su propio archivo.
 * - postcss-custom-media las resuelve a @media reales.
 *
 * Tailwind se retiró: estaba instalado y corriendo sin generar nada
 * (0 directivas @tailwind, 0 utilidades en los TSX).
 */
const config = {
  plugins: {
    '@csstools/postcss-global-data': {
      files: ['./src/common/styles/media.css'],
    },
    'postcss-custom-media': {},
  },
};

export default config;
