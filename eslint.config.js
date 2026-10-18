const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    ignores: [
      'dist/*',
      '.expo/*',
      'node_modules/*',
      'expo-env.d.ts',
      'src/types/database.ts',
      // Deno code: checked by the Supabase Edge Runtime, not the app's TypeScript/ESLint.
      'supabase/functions/**',
    ],
  },
]);
