import { defineConfig } from "oxlint"

// Group order for the union and intersection sorting rules, e.g. `Foo | string | "a" | null`
const typeGroups = [
	"named",
	"keyword",
	"operator",
	"literal",
	"function",
	"import",
	"conditional",
	"object",
	"tuple",
	"intersection",
	"union",
	"nullish"
]

// Worker code is limited to the Workers runtime.
// Scripts, tests and tool configs run on Bun and are exempt (see overrides)
const relativeImports = { regex: "^\\.{1,2}(/|$)", message: "Use the `~/` alias (or `$` for package.json)." }
const bunImports = { regex: "^bun($|:)", message: "Bun modules do not exist in the Worker runtime." }
const nonWorkerGlobals = [
	{ name: "Bun", message: "Bun does not exist in the Worker runtime." },
	{ name: "Buffer", message: "Use `Uint8Array`, `TextEncoder` and `TextDecoder`." },
	{ name: "process", message: "Read variables and secrets from the Worker `env` bindings." },
	{ name: "global", message: "Use `globalThis`." },
	{ name: "require", message: "Use ES module imports." },
	{ name: "module", message: "Use ES module exports." },
	{ name: "exports", message: "Use ES module exports." },
	{ name: "__dirname", message: "Workers have no module directory." },
	{ name: "__filename", message: "Workers have no module file path." },
	{ name: "setImmediate", message: "Use `queueMicrotask` or `setTimeout`." },
	{ name: "clearImmediate", message: "Use `clearTimeout`." }
]

export default defineConfig({
	plugins: ["import", "oxc", "promise", "typescript"],

	// ESLint plugins loaded via the (alpha) JS bridge to cover rules with no native Oxlint port, or no native autofix.
	// Aliases dodge Oxlint's reserved native plugin names - https://oxc.rs/docs/guide/usage/linter/js-plugins
	jsPlugins: [
		"eslint-plugin-no-only-tests",
		"eslint-plugin-perfectionist",
		"eslint-plugin-tsdoc",
		{ name: "ts-js", specifier: "@typescript-eslint/eslint-plugin" }
	],

	options: {
		denyWarnings: true,
		reportUnusedDisableDirectives: "warn",
		typeAware: true
	},

	env: {},

	// https://oxc.rs/docs/guide/usage/linter/config.html
	categories: {
		correctness: "warn",
		pedantic: "warn",
		perf: "warn",
		restriction: "warn",
		style: "warn",
		suspicious: "warn"
	},

	// Every category above is enabled, so their rules already warn. Only list a rule here if it needs options, a different severity, to be turned off, or is not covered by a category (nursery and JS plugins).
	rules: {
		// --- ESLint core: errors ---------------------------------------------
		"block-scoped-var": "error",
		"no-caller": "error",
		"no-class-assign": "error",
		"no-const-assign": "error",
		"no-constructor-return": "error",
		"no-delete-var": "error",
		"no-dupe-class-members": "error",
		"no-dupe-keys": "error",
		"no-eval": "error",
		"no-ex-assign": "error",
		"no-extend-native": "error",
		"no-func-assign": "error",
		"no-global-assign": "error",
		"no-import-assign": "error",
		"no-inner-declarations": ["error", "both"],
		"no-invalid-regexp": "error",
		"no-iterator": "error",
		"no-label-var": "error",
		"no-labels": "error",
		"no-loop-func": "error",
		"no-new-func": "error",
		"no-new-native-nonconstructor": "error",
		"no-nonoctal-decimal-escape": "error",
		"no-obj-calls": "error",
		"no-promise-executor-return": ["error", { allowVoid: false }],
		"no-self-assign": "error",
		"no-unexpected-multiline": "error",

		// --- ESLint core: configured -----------------------------------------
		"accessor-pairs": ["warn", { enforceForClassMembers: true, getWithoutSet: false, setWithoutGet: true }],
		"array-callback-return": ["warn", { allowImplicit: false, allowVoid: false, checkForEach: true }],
		"arrow-body-style": ["warn", "as-needed"],
		"curly": ["warn", "multi"],
		"eqeqeq": ["warn", "always"],
		"func-name-matching": [
			"warn",
			"always",
			{ considerPropertyDescriptor: true, includeCommonJSModuleExports: true }
		],
		"func-style": ["warn", "expression", { allowArrowFunctions: true }],
		"getter-return": ["warn", { allowImplicit: false }],
		"grouped-accessor-pairs": ["warn", "getBeforeSet"],
		"init-declarations": ["warn", "always"],
		"logical-assignment-operators": ["warn", "always", { enforceForIfStatements: true }],
		"no-cond-assign": ["warn", "always"],
		"no-console": ["warn", { allow: ["debug", "error", "info", "warn"] }],
		"no-else-return": ["warn", { allowElseIf: false }],
		"no-empty": ["warn", { allowEmptyCatch: false }],
		"no-empty-pattern": ["warn", { allowObjectPatternsAsParameters: false }],
		"no-implicit-coercion": [
			"warn",
			{ boolean: true, disallowTemplateShorthand: true, number: true, string: true }
		],
		"no-irregular-whitespace": [
			"warn",
			{ skipComments: false, skipJSXText: false, skipRegExps: false, skipStrings: false, skipTemplates: false }
		],
		"no-multi-assign": ["warn", { ignoreNonDeclaration: false }],
		"no-restricted-globals": ["warn", { checkGlobalObject: true, globals: nonWorkerGlobals }], // Node builtins are covered by `import/no-nodejs-modules`
		"no-restricted-imports": ["warn", { patterns: [relativeImports, bunImports] }], // A regex, because the glob patterns "./*" and "../*" let deeper paths such as "../../x" through
		"no-unsafe-negation": ["warn", { enforceForOrderingRelations: true }],
		"no-unsafe-optional-chaining": ["warn", { disallowArithmeticOperators: true }],
		"no-unused-vars": [
			"warn",
			{
				args: "all",
				argsIgnorePattern: "^_+",
				caughtErrors: "all",
				caughtErrorsIgnorePattern: "^_+",
				vars: "all",
				varsIgnorePattern: "^_+",

				// `--fix` removes unused imports, but leaves unused variables alone
				fix: { imports: "safe-fix", variables: "off" }
			}
		],
		"no-use-before-define": ["warn", { allowNamedExports: false, classes: true, functions: true, variables: true }],
		"use-isnan": ["warn", { enforceForIndexOf: true, enforceForSwitchCase: true }],
		"valid-typeof": ["warn", { requireStringLiterals: true }],

		// --- ESLint core: off ------------------------------------------------
		"capitalized-comments": "off",
		"complexity": "off",
		"func-names": "off",
		"id-length": "off",
		"id-match": "off",
		"max-classes-per-file": "off",
		"max-depth": "off",
		"max-lines": "off",
		"max-lines-per-function": "off",
		"max-nested-callbacks": "off",
		"max-params": "off",
		"max-statements": "off",
		"new-cap": "off",
		"no-bitwise": "off",
		"no-continue": "off",
		"no-implicit-globals": "off", // Permit explicit top-level consts
		"no-inline-comments": "off",
		"no-magic-numbers": "off",
		"no-multi-str": "off",
		"no-negated-condition": "off",
		"no-nested-ternary": "off",
		"no-param-reassign": "off",
		"no-plusplus": "off",
		"no-ternary": "off",
		"no-undefined": "off",
		"no-useless-return": "off",
		"no-void": "off",
		"no-warning-comments": "off",
		"one-var": "off",
		"sort-imports": "off",
		"sort-keys": "off",

		// --- TypeScript: opted in (nursery, so no category enables them) -----
		"typescript/no-unnecessary-condition": "warn",
		"typescript/prefer-optional-chain": "warn",

		// --- TypeScript: errors ----------------------------------------------
		"typescript/no-implied-eval": "error",

		// --- TypeScript: configured ------------------------------------------
		"typescript/array-type": ["warn", { default: "array-simple" }],
		"typescript/class-literal-property-style": ["warn", "getters"],
		"typescript/consistent-generic-constructors": ["warn", "type-annotation"],
		"typescript/consistent-indexed-object-style": ["warn", "record"],
		"typescript/consistent-type-definitions": ["warn", "type"],
		"typescript/consistent-type-exports": ["warn", { fixMixedExportsWithInlineTypeSpecifier: true }],
		"typescript/explicit-function-return-type": [
			"warn",
			{
				allowConciseArrowFunctionExpressionsStartingWithVoid: true,
				allowDirectConstAssertionInArrowFunctions: true,
				allowExpressions: true,
				allowFunctionsWithoutTypeParameters: false,
				allowHigherOrderFunctions: false,
				allowIIFEs: true,
				allowTypedFunctionExpressions: true
			}
		],
		"typescript/explicit-member-accessibility": ["warn", { accessibility: "explicit" }],
		"typescript/no-base-to-string": ["warn", { ignoredTypeNames: ["RegExp", "URL", "URLSearchParams"] }],
		"typescript/no-confusing-void-expression": ["warn", { ignoreArrowShorthand: false, ignoreVoidOperator: false }],
		"typescript/no-duplicate-type-constituents": ["warn", { ignoreIntersections: false, ignoreUnions: false }],
		"typescript/no-explicit-any": ["warn", { fixToUnknown: true, ignoreRestArgs: false }],
		"typescript/no-floating-promises": ["warn", { ignoreIIFE: false, ignoreVoid: false }],
		"typescript/no-inferrable-types": ["warn", { ignoreParameters: false, ignoreProperties: false }],
		"typescript/no-invalid-void-type": ["warn", { allowAsThisParameter: false, allowInGenericTypeArguments: true }],
		"typescript/no-meaningless-void-operator": ["warn", { checkNever: true }],
		"typescript/no-misused-promises": [
			"warn",
			{ checksConditionals: true, checksSpreads: true, checksVoidReturn: true }
		],
		"typescript/no-namespace": ["warn", { allowDeclarations: true, allowDefinitionFiles: true }],
		"typescript/parameter-properties": ["warn", { prefer: "class-property" }],
		"typescript/restrict-plus-operands": [
			"warn",
			{
				allowAny: false,
				allowBoolean: false,
				allowNullish: false,
				allowNumberAndString: false,
				allowRegExp: false,
				skipCompoundAssignments: false
			}
		],
		"typescript/restrict-template-expressions": [
			"warn",
			{
				allowAny: false,
				allowArray: false,
				allowBoolean: false,
				allowNever: false,
				allowNullish: false,
				allowNumber: false,
				allowRegExp: false
			}
		],
		"typescript/return-await": ["warn", "always"],
		"typescript/strict-boolean-expressions": [
			"warn",
			{
				allowAny: false,
				allowNullableBoolean: false,
				allowNullableEnum: false,
				allowNullableNumber: false,
				allowNullableObject: false,
				allowNullableString: false,
				allowNumber: false,
				allowString: false
			}
		],
		"typescript/switch-exhaustiveness-check": [
			"warn",
			{ allowDefaultCaseForExhaustiveSwitch: true, requireDefaultForNonUnion: true }
		],
		"typescript/triple-slash-reference": ["warn", { lib: "never", path: "never", types: "never" }],

		// --- TypeScript: off -------------------------------------------------
		"typescript/consistent-return": "off",
		"typescript/consistent-type-assertions": "off",
		"typescript/consistent-type-imports": "off",
		"typescript/no-extraneous-class": "off",
		"typescript/no-unnecessary-type-parameters": "off",
		"typescript/non-nullable-type-assertion-style": "off",
		"typescript/prefer-namespace-keyword": "off",
		"typescript/prefer-readonly-parameter-types": "off",

		// --- Import: configured ----------------------------------------------
		"import/extensions": [
			"warn",
			"never",
			{ bin: "always", html: "always", sql: "always", txt: "always", wasm: "always" } // Wrangler declares these asset types in `worker-configuration.d.ts`, and they are imported by extension
		],
		"import/no-duplicates": ["warn", { considerQueryString: true, preferInline: true }],

		// --- Import: off -----------------------------------------------------
		"import/consistent-type-specifier-style": "off",
		"import/exports-last": "off",
		"import/first": "off",
		"import/group-exports": "off",
		"import/max-dependencies": "off",
		"import/newline-after-import": "off",
		"import/no-named-export": "off",
		"import/no-relative-parent-imports": "off", // `no-restricted-imports` already covers these
		"import/no-unassigned-import": "off",
		"import/prefer-default-export": "off",
		"import/unambiguous": "off",

		// --- Promise: opted in (nursery) -------------------------------------
		"promise/no-return-in-finally": "warn",

		// --- Promise: off ----------------------------------------------------
		"promise/always-return": "off",
		"promise/avoid-new": "off",
		"promise/catch-or-return": "off",
		"promise/param-names": "off",
		"promise/prefer-await-to-callbacks": "off",
		"promise/prefer-await-to-then": "off",

		// --- Oxc: off --------------------------------------------------------
		"oxc/no-async-await": "off",
		"oxc/no-optional-chaining": "off",
		"oxc/no-rest-spread-properties": "off",

		// --- JS plugins ------------------------------------------------------
		"no-only-tests/no-only-tests": "warn",
		"perfectionist/sort-intersection-types": ["warn", { groups: typeGroups, type: "natural" }],
		"perfectionist/sort-union-types": ["warn", { groups: typeGroups, type: "natural" }],
		"ts-js/member-ordering": [
			"warn",
			{ default: ["signature", "field", "constructor", "accessor", "get", "set", "method"] }
		],
		"ts-js/method-signature-style": ["warn", "property"],
		"tsdoc/syntax": "warn", // Tags TypeDoc adds are declared in tsdoc.json

		// --- Off because another enabled rule covers it ----------------------
		"no-duplicate-imports": "off", // import/no-duplicates
		"no-eq-null": "off", // eqeqeq
		"no-implied-eval": "off", // typescript/no-implied-eval
		"no-throw-literal": "off", // typescript/only-throw-error
		"prefer-promise-reject-errors": "off", // typescript/prefer-promise-reject-errors
		"require-await": "off", // typescript/require-await (the core rule also clashes with typescript/promise-function-async)
		"typescript/method-signature-style": "off", // ts-js/method-signature-style, which can autofix

		// --- Off because it is deprecated upstream ---------------------------
		"typescript/ban-types": "off", // typescript/no-empty-object-type, no-unsafe-function-type, no-wrapper-object-types
		"typescript/no-empty-interface": "off", // typescript/no-empty-object-type
		"typescript/no-var-requires": "off", // typescript/no-require-imports
		"typescript/prefer-ts-expect-error": "off" // typescript/ban-ts-comment
	},

	overrides: [
		{
			files: ["**/*.d.{ts,tsx}"],
			rules: {
				// Ambient global declarations use var inside declare global {}
				"no-inner-declarations": "off",

				// Interfaces are preferred when using 'declare global { namespace ...}' blocks
				"typescript/consistent-type-definitions": "off"
			}
		},

		{
			files: ["**/*.test.{ts,tsx}"],
			rules: {
				// Uninitialized declarations are common in tests (e.g. captured inside beforeEach)
				"init-declarations": "off",

				// Relax async/await usage in tests
				"no-await-in-loop": "off",

				// Non-null assertions are banned in real code, but acceptable in tests (e.g. asserting a captured spy call exists)
				"typescript/no-non-null-assertion": "off",

				// Relax type casting in tests
				"typescript/no-unsafe-type-assertion": "off"
			}
		},

		// Configuration files often import configuration files and export a default object
		{
			files: ["*.config.ts"],
			rules: {
				"import/extensions": "off",
				"import/no-default-export": "off"
			}
		},

		// Runs on Bun, outside the Worker: Node and Bun APIs are fine here (keep in step with tsconfig.bun.json)
		{
			files: ["scripts/**/*.ts", "**/*.test.{ts,tsx}", "*.config.ts"],
			rules: {
				"import/no-nodejs-modules": "off",
				"no-restricted-globals": "off",
				"no-restricted-imports": ["warn", { patterns: [relativeImports] }]
			}
		},

		// Wrangler uses a default export for the fetch entrypoints
		{
			files: ["source/main.ts", "source/routes/**/*.ts"],
			rules: {
				"import/no-default-export": "off"
			}
		}
	],

	// `node_modules` is listed because Oxlint will lint it if no ignore file excludes it
	ignorePatterns: ["dist/", "docs/", "node_modules/", "**/*.{cjs,js,jsx,mjs}"]
})
