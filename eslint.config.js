import js from '@eslint/js'
import htmlParser from '@html-eslint/parser'
import prettier from 'eslint-config-prettier/flat'
import tailwind from 'eslint-plugin-better-tailwindcss'
import { getDefaultSelectors } from 'eslint-plugin-better-tailwindcss/defaults'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import ts from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist/', '.wxt/']),
  {
    files: ['**/*.{js,ts}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.webextensions } },
    rules: { eqeqeq: 'error', 'no-var': 'error', 'prefer-const': 'error' },
  },
  { files: ['**/*.ts'], extends: [ts.configs.recommended] },
  { files: ['src/**/*.html'], languageOptions: { parser: htmlParser } },
  {
    files: ['src/**/*.{ts,html}'],
    extends: [tailwind.configs['recommended-error']],
    settings: {
      'better-tailwindcss': {
        entryPoint: 'src/app.css',
        detectComponentClasses: true,
        selectors: [
          ...getDefaultSelectors(),
          // el('div', { className: '…' })
          { kind: 'callee', name: '^el$', targetArgument: 1, match: [{ type: 'objectValues', path: '^className$' }] },
          { kind: 'variable', name: '^[A-Z_]+_CLASS$', match: [{ type: 'strings' }] },
        ],
      },
    },
    rules: {
      // Prettier owns line breaks.
      'better-tailwindcss/enforce-consistent-line-wrapping': 'off',
      'better-tailwindcss/enforce-consistent-important-position': 'error',
      'better-tailwindcss/enforce-consistent-variable-syntax': 'error',
      'better-tailwindcss/enforce-consistent-variant-order': 'error',
      'better-tailwindcss/enforce-shorthand-classes': 'error',
    },
  },
  prettier,
])
