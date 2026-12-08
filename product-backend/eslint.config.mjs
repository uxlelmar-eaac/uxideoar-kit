// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs', 'dist/**', 'coverage/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      // El código fuente es TypeScript con sintaxis de módulos ES (import/export);
      // que el *output* sea CommonJS no cambia cómo debe parsearse la fuente.
      sourceType: 'module',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      // El runtime arranca con --unhandled-rejections=strict: una promesa sin
      // await tumba el proceso. Debe ser error, no aviso.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      // El logger de la aplicación es Winston; console solo se tolera en
      // bootstrap y en los scripts de seed.
      'no-console': 'warn',
      // El formateo lo dicta Prettier y se valida en CI (pnpm run format:check).
      'prettier/prettier': 'error',
    },
  },
);
