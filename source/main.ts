import { findIp } from "@arcjet/ip"
import { captureException, consoleLoggingIntegration, withSentry, type CloudflareOptions } from "@sentry/cloudflare"

import { BASE_URL } from "~/constants"
import { indexRoute } from "~/routes"
import { referenceRoute } from "~/routes/reference"
import { scheduleRoute } from "~/routes/schedule"
import { Route, type RouteProps } from "~/types/route"
import { FileSuffix, prepareConverted } from "~/utilities/convert"
import { EnvironmentName, isEnvironmentName, normaliseEnvironmentVariables } from "~/utilities/environment"
import { nullish } from "~/utilities/null"
import { errorResponse } from "~/utilities/response"
import { S3Client } from "~/utilities/s3"

import PACKAGE from "$"

/**
 * The main entry point for the Cloudflare Worker.
 * This handles all incoming HTTP requests & should provide a JSON response.
 * @param request - The incoming HTTP request.
 * @param env - The environment variables.
 * @param context - Arbitrary Cloudflare request context.
 * @returns The HTTP response.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
const fetch: ExportedHandlerFetchHandler<Env> = async (request, _env, _context) => {
	const env = normaliseEnvironmentVariables(_env)
	if (Object.keys(env).length === 0) return errorResponse("Unable to parse environment variables.", 500)
	if (!isEnvironmentName(env.NODE_ENV)) return errorResponse("Unable to determine runtime environment.", 500)

	const url = new URL(request.url)
	const host = nullish(request.headers.get("Host"))
	if (env.NODE_ENV === EnvironmentName.Production && url.origin !== BASE_URL.origin && host !== BASE_URL.host)
		return errorResponse("Unknown target origin or host.", 400)

	const ipAddress =
		nullish(findIp(request, { platform: "cloudflare" })) ??
		(env.NODE_ENV !== EnvironmentName.Production ? "127.0.0.1" : "")
	if (ipAddress.length === 0) return errorResponse("Unable to determine the request IP address.", 500)

	const context: ExecutionContext<RouteProps> = {
		..._context,

		// Sentry does not capture background rejections by itself
		waitUntil: promise => {
			_context.waitUntil(
				promise.catch((error: unknown) => {
					console.error(error)
					captureException(error)
				})
			)
		},

		props: {
			url,
			ipAddress,
			environmentName: env.NODE_ENV
		}
	}

	const path = nullish(url.pathname) ?? "/"

	// The date is optional, and so is the slash before it
	const prefix = `${path}/`
	if (prefix.startsWith(Route.Reference)) return await referenceRoute(request, env, context)
	if (prefix.startsWith(Route.Schedule)) return await scheduleRoute(request, env, context)

	switch (path) {
		case Route.Index.valueOf():
			return await indexRoute(request, env, context)

		default:
			return errorResponse("Unknown route.", 404)
	}
}

/**
 * Converts the files published today to JSON, so that requests for them only wait on the cache.
 * @param controller - The details of the scheduled event.
 * @param _env - The environment variables.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
const scheduled: ExportedHandlerScheduledHandler<Env> = async (controller, _env) => {
	const env = normaliseEnvironmentVariables(_env)
	const client = new S3Client(env)
	const date = new Date(controller.scheduledTime).toISOString().slice(0, 10)

	// One at a time to limit memory usage
	await prepareConverted(env, client, date, FileSuffix.Reference)
	await prepareConverted(env, client, date, FileSuffix.Schedule)
}

// Capture any errors into Sentry - https://docs.sentry.io/platforms/javascript/guides/cloudflare/
export default withSentry(
	(_env: Env): CloudflareOptions => {
		const env = normaliseEnvironmentVariables(_env)
		if (!isEnvironmentName(env.NODE_ENV)) return { enabled: false }

		return {
			enabled: env.NODE_ENV === EnvironmentName.Production,

			dsn: env.SENTRY_DSN ?? undefined,

			dist: PACKAGE.version,
			release: env.CF_VERSION_METADATA.id,
			environment: env.NODE_ENV,

			sampleRate: 1.0,
			tracesSampleRate: 1.0,

			integrations: [consoleLoggingIntegration({ levels: ["error", "warn", "info"] })],

			initialScope: scope => {
				if (env.NODE_ENV !== EnvironmentName.Production) scope.setLevel("debug")
				return scope
			}
		} satisfies CloudflareOptions
	},
	{ fetch, scheduled }
)
