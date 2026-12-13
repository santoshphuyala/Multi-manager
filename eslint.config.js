import globals from 'globals';
export default [
  { ignores: ['vendor/**', 'test-results/**', 'playwright-report/**'] },
  {
    languageOptions: { globals: { ...globals.browser, Papa: 'readonly', XLSX: 'readonly' } },
    rules: {
      'no-undef': 'error',
      'no-redeclare': 'error',
      'no-unused-vars': ['error', { caughtErrors: 'none' }],
      'no-dupe-keys': 'error',
      'no-eval': 'error',
      'no-unreachable': 'error',
    },
  },
  { files: ['tests/**', 'tools/**', '*.config.js'], languageOptions: { globals: globals.node } },
];
