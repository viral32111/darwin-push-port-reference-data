import { defineConfig } from "oxfmt"

export default defineConfig({
	// Indent with tabs
	useTabs: true,
	tabWidth: 4,

	// Avoid useless punctuation
	trailingComma: "none",
	arrowParens: "avoid",
	semi: false,

	// Prefer double quotes (JSON standard)
	singleQuote: false,
	quoteProps: "consistent",

	// Improve readability
	printWidth: 120,
	bracketSpacing: true,
	bracketSameLine: true,
	objectWrap: "preserve",

	// Linux-style files
	endOfLine: "lf",

	// Order imports automatically
	sortImports: {
		order: "asc",
		ignoreCase: true,

		newlinesBetween: true,
		partitionByNewline: false,
		partitionByComment: true,
		sortSideEffects: false,

		internalPattern: ["~/"],
		groups: ["side_effect", "runtime", "external", "internal", "metadata", "style"],
		customGroups: [
			// 'builtin' group does not include Bun :(
			{ groupName: "runtime", elementNamePattern: ["bun", "bun:*", "node:*", "node:*/*"] },

			{ groupName: "metadata", elementNamePattern: ["$"] }
		]
	},

	// Leave package.json keys as they are
	sortPackageJson: false,

	// Ignore non-source files
	ignorePatterns: ["**/*.{html,svg,txt,md,log,yml,yaml,sh,bash,ini}"]
})
