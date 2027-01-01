import { Route, type RouteHandler } from "~/types/route"
import { FileSuffix } from "~/utilities/convert"
import { fileResponse } from "~/utilities/file"

/**
 * Responds with the reference data for a date.
 * @param request - The incoming HTTP request.
 * @param env - The environment variables.
 * @param context - Arbitrary Cloudflare request context.
 * @returns The HTTP response.
 * @author Claude Code \<claude\@anthropic.com\>
 * @since 0.1.0
 */
export const referenceRoute: RouteHandler = async (request, env, context) =>
	await fileResponse(
		request,
		env,
		context.props.url.pathname.slice(Route.Reference.length),
		FileSuffix.Reference,
		context
	)

export default referenceRoute
