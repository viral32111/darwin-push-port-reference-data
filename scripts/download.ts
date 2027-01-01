import { argv, write } from "bun"
import { join } from "node:path"
import { cwd, env as processEnv } from "node:process"
import { parseArgs } from "node:util"

import { z } from "zod"

import { FileSuffix, getFileDate, listFiles, serialiseXML } from "~/utilities/convert"
import { normaliseEnvironmentVariables } from "~/utilities/environment"
import { S3Client } from "~/utilities/s3"

const { positionals } = parseArgs({
	args: argv,
	strict: true,
	allowPositionals: true
})

const date = z.iso
	.date()
	.nullable()
	.parse(positionals.slice(2)[0] ?? null)

// The bindings do not exist outside of the Worker, but only the cache uses them
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const env = normaliseEnvironmentVariables(processEnv as unknown as Env)
const client = new S3Client(env)

/**
 * Downloads the latest file of each date, or only of the requested date, then writes them as both XML and JSON.
 * A file is not written unless all of it is downloaded and converted.
 * @param directory - The name of the directory to write to, within the data directory.
 * @param suffix - The key suffix of the files.
 * @throws If there are no files.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const download = async (directory: string, suffix: FileSuffix): Promise<void> => {
	// Later revisions replace earlier ones, as the keys are in order
	const keys = new Map((await listFiles(env, client, date, suffix)).map(key => [getFileDate(env, key), key]))
	if (keys.size === 0) throw new Error(`No '${suffix}' file exists for ${date ?? "any date"}.`)

	// One at a time to limit memory usage
	/* oxlint-disable no-await-in-loop */
	for (const [fileDate, key] of keys) {
		const { body } = await client.getObject(key)
		if (body === null) throw new Error("S3 object has no body.")
		const xml = await new Response(body.pipeThrough(new DecompressionStream("gzip"))).blob()

		const json: string[] = []
		for await (const chunk of serialiseXML(xml.stream())) json.push(chunk)

		const path = join(cwd(), "data", directory, fileDate)
		await write(`${path}.xml`, xml)
		await write(`${path}.json`, json.join(""))
		console.info(`${key} -> ${path}.{xml,json}`)
	}
}

await download("reference", FileSuffix.Reference)
await download("schedule", FileSuffix.Schedule)
