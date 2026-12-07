import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { FlatCompat } from '@eslint/eslintrc';
import prettier from 'eslint-config-prettier';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const NO_INLINE_COLOR = {
  selector:
    "JSXAttribute[name.name='style'] Property[key.name=/^(color|background|backgroundColor|borderColor|fill|stroke)$/]",
  message:
    'Set colors in a CSS module with semantic tokens, not in style={{}}.',
};

// File, color, range and hidden inputs have no kit equivalent.
const NO_RAW_CONTROLS = [
  {
    selector: 'JSXOpeningElement[name.name=/^(button|select|textarea)$/]',
    message:
      'Use Button, IconButton, Chip, Select or Textarea from @/common/ui.',
  },
  {
    selector:
      "JSXOpeningElement[name.name='input']:not(:has(JSXAttribute[name.name='type'][value.value=/^(file|color|range|hidden)$/]))",
    message: 'Use Input, Checkbox, Switch or Radio from @/common/ui.',
  },
];

const eslintConfig = [
  {
    ignores: ['.next/**', 'out/**', 'build/**', 'coverage/**', 'next-env.d.ts'],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      'no-restricted-syntax': ['error', NO_INLINE_COLOR],
    },
  },
  {
    files: ['src/**/*.tsx'],
    ignores: ['src/common/ui/**', '**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': ['error', NO_INLINE_COLOR, ...NO_RAW_CONTROLS],
    },
  },
  // Debe ir el último: desactiva las reglas de ESLint que chocan con Prettier.
  prettier,
];

export default eslintConfig;
