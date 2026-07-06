// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },

  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,

  // ===============================
  // 공통 언어 / 파서 설정
  // ===============================
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // ===============================
  // 기본 규칙 (production + test 공통)
  // ===============================
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },

  // ===============================
  // 테스트 파일 전용 규칙 완화
  // ===============================
  {
    files: ['**/*.spec.ts', '**/*.test.ts'],
    rules: {
      // 테스트에서는 mock / spy 때문에 현실적으로 허용
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',

      // async 테스트에서 await 없는 케이스 허용
      '@typescript-eslint/require-await': 'off',

      // 테스트 코드에서는 console 허용
      'no-console': 'off',
    },
  },
);
