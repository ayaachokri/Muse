import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import { defineConfig, globalIgnores } from 'eslint/config'

const forbid = (group, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group, message }] }]
})

export default defineConfig([
  globalIgnores(['out/**', 'dist/**', 'node_modules/**', 'coverage/**']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
    }
  },
  // Renderer: browser only. Talks to the outside world through window.muse.
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...forbid(
        ['**/main/**', '**/preload/**', 'electron', 'node:*', 'fs', 'path', 'child_process'],
        'The renderer must not import Node/Electron/main code. Use window.muse.'
      )
    }
  },
  // Main & preload: never import renderer code.
  {
    files: ['src/main/**/*.ts', 'src/preload/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: forbid(['**/renderer/**'], 'Main/preload must not import renderer code.')
  },
  // Shared: pure, environment-neutral.
  {
    files: ['src/shared/**/*.ts'],
    rules: forbid(
      ['**/main/**', '**/preload/**', '**/renderer/**', 'electron', 'node:*', 'fs', 'path'],
      'src/shared must stay environment-neutral.'
    )
  },
  {
    files: ['*.config.{js,mjs,ts}', 'tests/**/*.ts', 'scripts/**/*.mjs'],
    languageOptions: { globals: globals.node }
  }
])
