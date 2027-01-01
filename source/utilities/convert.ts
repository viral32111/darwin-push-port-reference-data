import type { EnvironmentVariables } from "~/utilities/environment"
import type { S3Client } from "~/utilities/s3"
import { isWhitespace, readTags } from "~/utilities/xml"

/**
 * How long converted files are cached for, in seconds.
 * Deploying abandons every existing entry, so this is also what removes them.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const CACHE_TTL = 7 * 24 * 60 * 60

/**
 * The key suffixes of the files published by Darwin.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export enum FileSuffix {
	Reference = "_ref_v4.xml.gz",
	Schedule = "_v8.xml.gz"
}

/**
 * The JSON key of the child elements and text within an element, in document order.
 * This is the only key that is not from the XML, and cannot conflict as XML names never contain a dollar sign.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const CHILDREN_KEY = "$children"

/**
 * Converts an XML document to JSON as it is streamed, without any knowledge of what the document contains.
 * Each element becomes an object with its name as the only key, which holds its attributes and children.
 * Names and values are kept verbatim, so every value is a string.
 * Whitespace is only dropped where it separates elements.
 * @param xml - The decompressed XML.
 * @returns The chunks of JSON.
 * @throws If the XML is malformed.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const serialiseXML = async function* (xml: ReadableStream<Uint8Array>): AsyncGenerator<string, void> {
	const open: Array<{ readonly hasAttributes: boolean; hasChildren: boolean }> = []

	for await (const tags of readTags(xml)) {
		let json = ""

		for (const { name, attributes, isStart, isEnd, text } of tags) {
			const parent = open.at(-1)
			const hasText = !isWhitespace(text) || (!isStart && text !== "" && parent?.hasChildren === false)

			for (const child of [
				hasText ? JSON.stringify(text) : null,
				isStart ? `{${JSON.stringify(name)}:{` : null
			]) {
				if (child === null) continue

				if (parent?.hasChildren === true) json += ","
				else if (parent !== undefined) {
					json += `${parent.hasAttributes ? "," : ""}"${CHILDREN_KEY}":[`
					parent.hasChildren = true
				}
				json += child
			}

			if (isStart) {
				let separator = ""
				for (const [key, value] of attributes) {
					json += `${separator}${JSON.stringify(key)}:${JSON.stringify(value)}`
					separator = ","
				}
				if (!isEnd) open.push({ hasAttributes: attributes.size > 0, hasChildren: false })
			} else open.pop()

			if (isEnd) json += !isStart && parent?.hasChildren === true ? "]}}" : "}}"
		}

		if (json !== "") yield json
	}
}

/**
 * Downloads a file and converts it to gzipped JSON.
 * It is converted as the result is read, so malformed XML errors the stream instead of rejecting.
 * @param client - The client for the bucket containing the original file.
 * @param key - The key of the original file.
 * @returns The gzipped JSON.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const downloadConverted = async (client: S3Client, key: string): Promise<ReadableStream> => {
	const { body } = await client.getObject(key)
	if (body === null) throw new Error("S3 object has no body.")

	const chunks = serialiseXML(body.pipeThrough(new DecompressionStream("gzip")))
	const encoder = new TextEncoder()
	const json: ReadableStream<Uint8Array> = new ReadableStream({
		pull: async controller => {
			const { done, value } = await chunks.next()
			if (done === true) controller.close()
			else controller.enqueue(encoder.encode(value))
		}
	})
	return json.pipeThrough(new CompressionStream("gzip"))
}

/**
 * Gets the cache key of a converted file.
 * It is specific to the deployed version of the Worker, as a deployment can change the JSON structure.
 * @param env - The environment variables.
 * @param key - The key of the original file.
 * @returns The cache key.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const getCacheKey = (env: EnvironmentVariables, key: string): string => `${env.CF_VERSION_METADATA.id}/${key}`

/**
 * Caches a converted file.
 * The compressed result is held in memory first, as KV can keep a truncated value if a stream errors while it is being written.
 * @param env - The environment variables.
 * @param key - The key of the original file.
 * @param converted - The gzipped JSON.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const cacheConverted = async (env: EnvironmentVariables, key: string, converted: ReadableStream): Promise<void> => {
	const value = await new Response(converted).arrayBuffer()
	await env.DPPRD_CACHE.put(getCacheKey(env, key), value, { expirationTtl: CACHE_TTL })
}

/**
 * Matches the timestamp that begins the name of each file, as YYYYMMDDhhmmss.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const TIMESTAMP_PATTERN = /^\d{8}(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/u

/**
 * Lists the files published on a date, or on any date.
 * Darwin can publish a revision at any time, always as a new key with a later timestamp.
 * @param env - The environment variables.
 * @param client - The client for the bucket containing the files.
 * @param date - The date in ISO 8601 format, e.g. 2026-12-24, or null for any.
 * @param suffix - The key suffix of the file.
 * @returns The keys of the files, from oldest to latest.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const listFiles = async (
	env: EnvironmentVariables,
	client: S3Client,
	date: string | null,
	suffix: FileSuffix
): Promise<string[]> => {
	const prefix = env.DPPRD_S3_OBJECT_PREFIX ?? ""
	const objects = await client.listObjects(prefix + (date?.replaceAll("-", "") ?? ""))

	// Only the timestamp differs between the remaining keys, and it is a fixed length, so they sort chronologically
	return objects
		.map(({ key }) => key)
		.filter(key => key.endsWith(suffix) && TIMESTAMP_PATTERN.test(key.slice(prefix.length, -suffix.length)))
		.toSorted()
}

/**
 * Finds the latest file published on a date, or on any date.
 * @param env - The environment variables.
 * @param client - The client for the bucket containing the files.
 * @param date - The date in ISO 8601 format, e.g. 2026-12-24, or null for any.
 * @param suffix - The key suffix of the file.
 * @returns The key of the file, or null if there is none.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const findFile = async (
	env: EnvironmentVariables,
	client: S3Client,
	date: string | null,
	suffix: FileSuffix
): Promise<string | null> => (await listFiles(env, client, date, suffix)).at(-1) ?? null

/**
 * Gets the date a file was published from its key.
 * @param env - The environment variables.
 * @param key - The key of the file, from listFiles() or findFile().
 * @returns The date in ISO 8601 format, e.g. 2026-12-24.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const getFileDate = (env: EnvironmentVariables, key: string): string => {
	const timestamp = key.slice(env.DPPRD_S3_OBJECT_PREFIX?.length ?? 0)
	return [timestamp.slice(0, 4), timestamp.slice(4, 6), timestamp.slice(6, 8)].join("-")
}

/**
 * Reads a file as gzipped JSON, converting it only if it is not cached.
 * A file being converted is returned as it is converted, while also being cached in the background.
 * @param env - The environment variables.
 * @param client - The client for the bucket containing the original file.
 * @param key - The key of the original file.
 * @param context - The context of the request, to finish caching after responding.
 * @returns The gzipped JSON.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const readConverted = async (
	env: EnvironmentVariables,
	client: S3Client,
	key: string,
	context: Pick<ExecutionContext, "waitUntil">
): Promise<ReadableStream> => {
	const cached = await env.DPPRD_CACHE.get(getCacheKey(env, key), "stream")
	if (cached !== null) return cached

	const [converted, copy] = (await downloadConverted(client, key)).tee()
	context.waitUntil(cacheConverted(env, key, copy))
	return converted
}

/**
 * Converts the latest file published on a date ahead of any requests for it, unless that has already been done.
 * Only warns if there is no file, as the first of the day is published at around 02:05 UK time, and some days such as Christmas may have none.
 * @param env - The environment variables.
 * @param client - The client for the bucket containing the original file.
 * @param date - The date in ISO 8601 format, e.g. 2026-12-24.
 * @param suffix - The key suffix of the file.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const prepareConverted = async (
	env: EnvironmentVariables,
	client: S3Client,
	date: string,
	suffix: FileSuffix
): Promise<void> => {
	const key = await findFile(env, client, date, suffix)
	if (key === null) {
		console.warn(`Unable to find a Darwin '${suffix}' file date ${date}!`)
		return
	}

	const cached = await env.DPPRD_CACHE.get(getCacheKey(env, key), "stream")
	if (cached === null) await cacheConverted(env, key, await downloadConverted(client, key))
	else await cached.cancel()
}
