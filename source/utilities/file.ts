import { z } from "zod"

import { DEFAULT_HTTP_RESPONSE_HEADERS } from "~/constants"
import { findFile, getFileDate, readConverted, type FileSuffix } from "~/utilities/convert"
import type { EnvironmentVariables } from "~/utilities/environment"
import { errorResponse } from "~/utilities/response"
import { S3Client } from "~/utilities/s3"

/**
 * The media types that files are available as.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
enum MediaType {
	JSON = "application/json",
	XML = "application/xml"
}

/**
 * Responds with the latest file published on a date, as gzip-encoded XML or JSON depending on the Accept header.
 * XML is streamed from the bucket exactly as stored, only JSON is cached.
 * Redirects to the date of the latest file if no date is given.
 * @param request - The incoming HTTP request.
 * @param env - The environment variables.
 * @param date - The date in ISO 8601 format, e.g. 2026-12-24, or empty for the latest.
 * @param suffix - The key suffix of the file.
 * @param context - The context of the request.
 * @returns The HTTP response.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const fileResponse = async (
	request: Pick<Request, "headers" | "method" | "url">,
	env: EnvironmentVariables,
	date: string,
	suffix: FileSuffix,
	context: Pick<ExecutionContext, "waitUntil">
): Promise<Response> => {
	if (request.method !== "GET" && request.method !== "HEAD") return errorResponse("Method not supported.", 405)

	const accept = request.headers.get("Accept")
	const mediaType = Object.values(MediaType).find(value => value.valueOf() === accept)
	if (mediaType === undefined)
		return errorResponse(`Must explicitly accept one of: ${Object.values(MediaType).join(", ")}.`, 406)

	if (date === "") {
		const latest = await findFile(env, new S3Client(env), null, suffix)
		if (latest === null) return errorResponse("No published objects on Darwin.", 404)

		const path = new URL(request.url).pathname.replace(/\/$/u, "")
		return new Response(null, {
			status: 307,
			headers: { ...DEFAULT_HTTP_RESPONSE_HEADERS, Location: `${path}/${getFileDate(env, latest)}` }
		})
	}

	if (!z.iso.date().safeParse(date).success) return errorResponse("Invalid date, expected format: YYYY-MM-DD.", 400)

	const client = new S3Client(env)
	const key = await findFile(env, client, date, suffix)
	if (key === null) return errorResponse("No published object exists on Darwin for this date.", 404)

	const body =
		mediaType === MediaType.JSON
			? await readConverted(env, client, key, context)
			: (await client.getObject(key)).body

	return new Response(body, {
		headers: {
			...DEFAULT_HTTP_RESPONSE_HEADERS,
			"Content-Type": mediaType,
			"Vary": "Accept",
			"Content-Encoding": "gzip"
		},
		encodeBody: "manual" // Already compressed
	})
}
