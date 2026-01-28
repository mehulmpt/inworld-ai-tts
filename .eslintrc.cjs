const { resolve } = require('node:path')

const project = resolve(process.cwd(), 'tsconfig.json')

module.exports = {
	root: true,
	extends: [
		'eslint:recommended',
		'plugin:@typescript-eslint/recommended',
		'plugin:@typescript-eslint/recommended-requiring-type-checking',
		'plugin:import/recommended',
		'plugin:import/typescript',
		'plugin:react/recommended',
		'plugin:react/jsx-runtime',
		'plugin:react-hooks/recommended',
		'prettier'
	],
	ignorePatterns: ['**/*.d.ts', 'dist/**', 'node_modules/**'],
	parser: '@typescript-eslint/parser',
	plugins: ['@typescript-eslint', 'import', 'react', 'react-hooks'],
	parserOptions: {
		sourceType: 'module',
		ecmaVersion: 2020,
		project,
		ecmaFeatures: {
			jsx: true
		}
	},
	settings: {
		'import/parsers': {
			'@typescript-eslint/parser': ['.ts', '.tsx']
		},
		'import/resolver': {
			typescript: {
				project
			}
		},
		react: {
			version: 'detect'
		}
	},
	rules: {
		// Disallow legacy globals
		'no-restricted-globals': [
			'error',
			'closed',
			'event',
			'fdescribe',
			'name',
			'length',
			'location',
			'parent',
			'top'
		],

		'no-use-before-define': 'warn',
		'import/no-unresolved': 'off',
		'no-empty-pattern': 'off',
		'no-debugger': 'error',

		// TypeScript rules
		'@typescript-eslint/no-unsafe-enum-comparison': 'warn',
		'@typescript-eslint/no-base-to-string': 'warn',

		// React rules
		'react-hooks/exhaustive-deps': 'error',
		'react/no-unescaped-entities': 'off',
		'react/prop-types': 'off',

		// Naming conventions
		'@typescript-eslint/naming-convention': [
			'warn',
			{
				selector: ['variableLike'],
				format: ['UPPER_CASE', 'StrictPascalCase', 'strictCamelCase'],
				leadingUnderscore: 'allow'
			},
			{
				selector: ['typeLike'],
				format: ['StrictPascalCase']
			}
		],

		// Type imports
		'@typescript-eslint/consistent-type-imports': [
			'error',
			{
				fixStyle: 'inline-type-imports'
			}
		],

		// Import rules
		'import/default': 'off',
		'import/no-self-import': 'error',
		'import/no-cycle': [
			'warn',
			{
				maxDepth: 1,
				ignoreExternal: true
			}
		],
		'import/no-named-as-default': 'off',
		'import/no-named-as-default-member': 'off',

		// Unused vars
		'@typescript-eslint/no-unused-vars': [
			'error',
			{
				vars: 'all',
				varsIgnorePattern: '^_',
				args: 'after-used',
				argsIgnorePattern: '^_'
			}
		],

		// Strict null checks
		'@typescript-eslint/no-non-null-asserted-optional-chain': 'error',
		'@typescript-eslint/no-non-null-assertion': 'error',
		'@typescript-eslint/strict-boolean-expressions': [
			'warn',
			{
				allowNullableBoolean: true,
				allowNullableString: true,
				allowString: true
			}
		],

		// Relaxed rules (can be tightened later)
		'@typescript-eslint/no-unnecessary-condition': 'off',
		'@typescript-eslint/no-unsafe-argument': 'off',
		'@typescript-eslint/no-unsafe-assignment': 'off',
		'@typescript-eslint/restrict-template-expressions': 'off',
		'@typescript-eslint/no-unsafe-call': 'off',
		'@typescript-eslint/no-explicit-any': 'warn',
		'@typescript-eslint/ban-ts-comment': 'warn',
		'@typescript-eslint/no-inferrable-types': 'warn',
		'@typescript-eslint/no-unsafe-member-access': 'off',
		'@typescript-eslint/no-unnecessary-type-assertion': 'warn',
		'@typescript-eslint/no-unsafe-return': 'warn',
		'@typescript-eslint/restrict-plus-operands': 'warn',
		'@typescript-eslint/no-floating-promises': 'warn',
		'@typescript-eslint/no-misused-promises': 'warn',
		'@typescript-eslint/require-await': 'warn',
		'@typescript-eslint/unbound-method': 'off',
		'@typescript-eslint/no-empty-function': 'warn',
		'@typescript-eslint/triple-slash-reference': 'warn',

		// General code quality
		'no-multi-assign': 'warn',
		'no-useless-escape': 'warn',
		'max-statements-per-line': ['warn', { max: 1 }],
		'no-case-declarations': 'warn',
		'no-extra-boolean-cast': 'warn',
		'prefer-const': 'warn',
		'no-constant-condition': 'warn',
		'no-inner-declarations': 'warn',
		'no-alert': 'warn'
	}
}
