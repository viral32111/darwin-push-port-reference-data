import type { RouteHandler } from "~/types/route"
import { errorResponse, successResponse } from "~/utilities/response"

import { version } from "$"

/**
 * Responds with runtime details.
 * @param request - The incoming HTTP request.
 * @param env - The environment variables.
 * @param context - Arbitrary Cloudflare request context.
 * @returns The HTTP response.
 * @author viral32111 \<contact\@viral32111.com\>
 * @since 0.1.0
 */
export const indexRoute: RouteHandler = (request, env, context) => {
	if (request.method !== "GET" && request.method !== "HEAD") return errorResponse("Method not supported.", 405)

	return successResponse({
		version,
		release: env.CF_VERSION_METADATA.id,
		environment: context.props.environmentName,
		request: {
			ipAddress: context.props.ipAddress,
			url: request.url,
			method: request.method,
			path: context.props.url.pathname,
			headers: Object.fromEntries(request.headers.entries()),
			parameters: Object.fromEntries(context.props.url.searchParams.entries()),
			location: {
				continent: request.cf?.continent ?? null,
				country: request.cf?.country ?? null,
				region: request.cf?.region ?? null,
				city: request.cf?.city ?? null,
				longitude: request.cf?.longitude ?? null,
				latitude: request.cf?.latitude ?? null,
				postCode: request.cf?.postalCode ?? null
			}
		},
		context
	})
}

export default indexRoute
