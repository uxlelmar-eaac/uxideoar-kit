/**
 * Pipeline PostCSS del panel del Kit: expone las @custom-media de
 * src/common/styles/tokens/media.css a todos los *.module.css.
 */
const config = {
  plugins: {
    '@csstools/postcss-global-data': {
      files: ['./src/common/styles/tokens/media.css'],
    },
    'postcss-custom-media': {},
  },
};

export default config;
