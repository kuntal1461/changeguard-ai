// ESLint config. Enforces the lightweight architecture in docs/folder-structure.md §2:
//   features → operations → core ; features/operations → adapters ; core imports nothing.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';

const ARCH_MESSAGE =
  'Breaks the layer rule in docs/folder-structure.md §2 ({{ from.element.types.[0] }} → {{ to.element.types.[0] }})';

export default tseslint.config(
  { ignores: ['node_modules/', 'coverage/', 'dist/', '.dist/', 'docs/', '.claude/'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // ---- Layer boundaries -------------------------------------------------------------
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { boundaries },
    settings: {
      'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js', '.json'] } },
      'boundaries/elements': [
        { type: 'core', pattern: 'src/core' },
        { type: 'operations', pattern: 'src/operations' },
        { type: 'adapters', pattern: 'src/adapters' },
        { type: 'feature', pattern: 'src/features/*', capture: ['name'] },
        { type: 'shared', pattern: 'src/shared' },
        // src/index.ts is outside every element, so it may re-export handlers from any feature.
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          message: ARCH_MESSAGE,
          policies: [
            // core: only itself
            { from: { element: { type: 'core' } }, allow: { to: { element: { type: 'core' } } } },
            // operations: core, adapters, shared (config), itself
            {
              from: { element: { type: 'operations' } },
              allow: { to: { element: { types: ['core', 'adapters', 'shared', 'operations'] } } },
            },
            // adapters: core (types), shared (config), itself
            {
              from: { element: { type: 'adapters' } },
              allow: { to: { element: { types: ['core', 'shared', 'adapters'] } } },
            },
            // a feature: core, operations, adapters, shared, and only ITS OWN folder
            {
              from: { element: { type: 'feature' } },
              allow: { to: { element: { types: ['core', 'operations', 'adapters', 'shared'] } } },
            },
            {
              from: { element: { type: 'feature' } },
              allow: {
                to: {
                  element: { type: 'feature', captured: { name: '{{ from.element.captured.name }}' } },
                },
              },
            },
            // shared: core (types) and itself
            {
              from: { element: { type: 'shared' } },
              allow: { to: { element: { types: ['core', 'shared'] } } },
            },
          ],
        },
      ],
    },
  },

  // ---- core/ is pure: no Forge, no clock, no randomness ----------------------------------
  {
    files: ['src/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@forge/*'], message: 'core/ is pure: call Forge through adapters/.' },
            { group: ['react', 'react/*'], message: 'core/ is pure: no UI code.' },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'core/ is pure: pass the time in as a parameter.' },
        { object: 'Math', property: 'random', message: 'core/ is pure and deterministic.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'core/ is pure: pass the time in as a parameter.',
        },
        { selector: "CallExpression[callee.name='fetch']", message: 'core/ is pure: no network.' },
      ],
    },
  },

  // ---- tests may use anything ----------------------------------------------------------
  {
    files: ['**/*.test.ts', 'test/**/*.ts'],
    rules: { 'boundaries/dependencies': 'off', 'no-restricted-syntax': 'off' },
  },
);
