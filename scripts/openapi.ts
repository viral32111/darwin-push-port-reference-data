import { argv, file } from "bun"
import { existsSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"
import { cwd } from "node:process"
import { parseArgs } from "node:util"

import yaml from "yaml"
import { createDocument } from "zod-openapi"

import PACKAGE from "$"

const specification = createDocument({
	openapi: "3.2.0",

	info: {
		title: "DPPRD API",
		description: "Developer documentation for the Darwin Push Port Reference Data API.",
		version: PACKAGE.version,
		license: { name: PACKAGE.license, identifier: PACKAGE.license }
	},

	servers: [{ url: PACKAGE.homepage }],

	components: {
		parameters: {},
		examples: {},
		securitySchemes: {},
		schemas: {}
	},

	paths: {}
})

/**********************************************************/

const { positionals } = parseArgs({
	args: argv,
	strict: true,
	allowPositionals: true
})

const outputFilePath = positionals.slice(2)[0] ?? join(cwd(), "docs", "openapi.yaml")

const outputDirectoryPath = dirname(outputFilePath)
if (!existsSync(outputDirectoryPath)) await mkdir(outputDirectoryPath, { recursive: true })

await file(outputFilePath).write(yaml.stringify(specification))
